"""Push-to-talk intercom: short voice clips sent from one screen to the others and to speakers.

A screen records while its talk button is held, then sends the clip over the websocket. The clip
is kept in memory for a few minutes and served from an unguessable URL, so tablets and media
players (which cannot send Home Assistant credentials) can fetch it. When ffmpeg is available the
clip is converted to MP3 first, because not every speaker or browser plays WebM or MP4 audio.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import logging
import secrets
import time
from dataclasses import dataclass
from typing import Any

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.network import NoURLAvailableError, get_url

_LOGGER = logging.getLogger(__name__)

CLIP_URL = "/api/horasanev/talk/{clip_id}"
CLIP_TTL = 1800  # seconds a clip stays fetchable; phones may open the notification later
MAX_CLIPS = 30
MAX_BYTES = 2_000_000  # about two minutes of compressed speech; the panel stops at 60 s
ALLOWED_MIME = ("audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/wav")
DATA_CLIPS = "horasanev_talk_clips"
DATA_VIEW = "horasanev_talk_view"


@dataclass
class Clip:
    data: bytes
    mime: str
    created: float


class TalkError(Exception):
    """A clip that cannot be accepted."""


def _clips(hass: HomeAssistant) -> dict[str, Clip]:
    return hass.data.setdefault(DATA_CLIPS, {})


@callback
def async_register_view(hass: HomeAssistant) -> None:
    if not hass.data.get(DATA_VIEW):
        hass.http.register_view(TalkClipView)
        hass.data[DATA_VIEW] = True


def _prune(clips: dict[str, Clip]) -> None:
    now = time.monotonic()
    for clip_id in [k for k, c in clips.items() if now - c.created > CLIP_TTL]:
        clips.pop(clip_id, None)
    while len(clips) > MAX_CLIPS:
        clips.pop(next(iter(clips)), None)


def decode_clip(audio_b64: str, mime: str) -> tuple[bytes, str]:
    """Validate the base64 payload from the panel."""
    base_mime = mime.split(";")[0].strip().lower()
    if base_mime not in ALLOWED_MIME:
        raise TalkError("unsupported audio type")
    if len(audio_b64) > MAX_BYTES * 4 // 3 + 8:
        raise TalkError("clip too long")
    try:
        data = base64.b64decode(audio_b64, validate=True)
    except (binascii.Error, ValueError) as err:
        raise TalkError("invalid audio data") from err
    if len(data) < 200:
        raise TalkError("clip too short")
    return data, base_mime


async def _to_mp3(hass: HomeAssistant, data: bytes) -> bytes | None:
    """Convert with Home Assistant's ffmpeg binary. None when ffmpeg is missing or fails.

    Loudness normalisation fails on silent clips, so a plain conversion is the fallback.
    """
    out = await _run_ffmpeg(hass, data, ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11"])
    if out is None:
        out = await _run_ffmpeg(hass, data, [])
    return out


async def _run_ffmpeg(hass: HomeAssistant, data: bytes, filters: list[str]) -> bytes | None:
    binary = "ffmpeg"
    try:
        from homeassistant.components.ffmpeg import get_ffmpeg_manager  # noqa: PLC0415

        binary = get_ffmpeg_manager(hass).binary
    except Exception:  # noqa: BLE001 - ffmpeg integration not loaded; try the plain binary
        pass
    try:
        proc = await asyncio.create_subprocess_exec(
            binary, "-hide_banner", "-loglevel", "error", "-i", "pipe:0",
            "-ac", "1", "-ar", "44100", "-b:a", "96k",
            *filters,
            "-f", "mp3", "pipe:1",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        out, err = await asyncio.wait_for(proc.communicate(data), timeout=20)
    except (OSError, TimeoutError) as exc:
        _LOGGER.debug("Talk clip conversion unavailable: %s", exc)
        return None
    if proc.returncode != 0 or not out:
        _LOGGER.debug("Talk clip conversion failed: %s", err.decode(errors="replace")[:300])
        return None
    return out


async def async_store_clip(hass: HomeAssistant, data: bytes, mime: str) -> tuple[str, str]:
    """Keep a clip and return (clip_id, served mime)."""
    if mime != "audio/mpeg":
        mp3 = await _to_mp3(hass, data)
        if mp3:
            data, mime = mp3, "audio/mpeg"
    clips = _clips(hass)
    _prune(clips)
    clip_id = secrets.token_hex(16)
    clips[clip_id] = Clip(data, mime, time.monotonic())
    return clip_id, mime


def clip_path(clip_id: str) -> str:
    return CLIP_URL.format(clip_id=clip_id)


def clip_absolute_url(hass: HomeAssistant, clip_id: str) -> str | None:
    """URL a media player on the LAN can fetch.

    The detected LAN address comes first: a stale internal_url setting must not break speakers.
    """
    api = getattr(hass.config, "api", None)
    if api is not None and getattr(api, "local_ip", None) and not getattr(api, "use_ssl", False):
        return f"http://{api.local_ip}:{api.port}{clip_path(clip_id)}"
    try:
        base = get_url(hass, prefer_external=False, allow_cloud=False)
    except NoURLAvailableError:
        return None
    return f"{base}{clip_path(clip_id)}"


async def async_play_on_speakers(
    hass: HomeAssistant, players: list[str], clip_id: str, mime: str
) -> list[str]:
    """Start the clip on media players. Returns the players that failed."""
    url = clip_absolute_url(hass, clip_id)
    if not url or not players:
        return list(players)
    failed: list[str] = []
    for player in players:
        try:
            await hass.services.async_call(
                "media_player",
                "play_media",
                {
                    "entity_id": player,
                    "media_content_id": url,
                    "media_content_type": "music" if mime == "audio/mpeg" else mime,
                },
                blocking=True,
            )
        except Exception as exc:  # noqa: BLE001 - one speaker must not stop the others
            _LOGGER.warning("Intercom clip could not play on %s: %s", player, exc)
            failed.append(player)
    return failed


def clip_phone_url(hass: HomeAssistant, clip_id: str) -> str | None:
    """URL a phone can fetch away from home: external or Nabu Casa address first."""
    try:
        base = get_url(hass, prefer_external=True, allow_cloud=True, allow_internal=True)
    except NoURLAvailableError:
        return None
    return f"{base}{clip_path(clip_id)}"


def android_services(hass: HomeAssistant) -> set[str]:
    """Notify services of Companion apps that registered as Android."""
    from homeassistant.util import slugify  # noqa: PLC0415

    found: set[str] = set()
    for entry in hass.config_entries.async_entries("mobile_app"):
        data = entry.data or {}
        if str(data.get("os_name", "")).lower() == "android" and data.get("device_name"):
            found.add(f"mobile_app_{slugify(data['device_name'])}")
    return found


def phone_services(hass: HomeAssistant, wanted: list[str]) -> list[str]:
    """Keep only Companion app notify services that exist."""
    have = hass.services.async_services().get("notify", {})
    return [s for s in wanted if s.startswith("mobile_app_") and s in have]


async def async_notify_phones(
    hass: HomeAssistant,
    services: list[str],
    title: str,
    message: str,
    clip_url: str | None = None,
) -> list[str]:
    """Push a notification to Companion app phones. Returns the services that failed.

    The notification arrives with the app closed. iOS plays the attached clip when the
    notification is long-pressed; Android opens the clip when it is tapped.
    """
    failed: list[str] = []
    android = android_services(hass) if clip_url else set()
    for service in phone_services(hass, services):
        data: dict[str, Any] = {
            "push": {"sound": "default", "interruption-level": "time-sensitive"},
            "channel": "HorasanEv interkom",
            "importance": "high",
            "priority": "high",
            "ttl": 0,
            "tag": "horasanev-talk" if clip_url else "horasanev-announce",
        }
        if clip_url:
            data["attachment"] = {"url": clip_url, "content-type": "mp3", "hide-thumbnail": False}
            data["url"] = clip_url
            data["clickAction"] = clip_url
        try:
            await hass.services.async_call(
                "notify", service, {"title": title, "message": message, "data": data}, blocking=True
            )
        except Exception as exc:  # noqa: BLE001 - one phone must not stop the others
            _LOGGER.warning("Intercom notification to %s failed: %s", service, exc)
            failed.append(service)
            continue
        if service in android:
            # Android can play the clip by itself, like a walkie-talkie: open it in the
            # default player even when the app is closed (needs "display over other apps").
            try:
                await hass.services.async_call(
                    "notify",
                    service,
                    {
                        "message": "command_activity",
                        "data": {
                            "intent_action": "android.intent.action.VIEW",
                            "intent_uri": clip_url,
                            "intent_type": "audio/mpeg",
                            "ttl": 0,
                            "priority": "high",
                        },
                    },
                    blocking=True,
                )
            except Exception as exc:  # noqa: BLE001
                _LOGGER.warning("Intercom auto-play on %s failed: %s", service, exc)
    return failed


class TalkClipView(HomeAssistantView):
    """Serve a stored clip. No login: the 128-bit id is the secret and expires in minutes."""

    url = CLIP_URL
    name = "api:horasanev:talk"
    requires_auth = False

    async def get(self, request: web.Request, clip_id: str) -> web.Response:
        try:
            from homeassistant.helpers.http import KEY_HASS  # noqa: PLC0415

            hass: HomeAssistant = request.app[KEY_HASS]
        except ImportError:  # older cores
            hass = request.app["hass"]
        clips = _clips(hass)
        _prune(clips)
        clip = clips.get(clip_id)
        if clip is None:
            return web.Response(status=404)
        return web.Response(
            body=clip.data,
            content_type=clip.mime,
            headers={"Cache-Control": "no-store"},
        )


def summary(clip_id: str, mime: str, extra: dict[str, Any]) -> dict[str, Any]:
    return {"type": "talk", "clip_id": clip_id, "url": clip_path(clip_id), "mime": mime, **extra}
