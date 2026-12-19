ARG BUILD_FROM
FROM ${BUILD_FROM}

# The integration that the add-on installs into Home Assistant.
COPY integration /opt/horasanev/horasanev
COPY run.sh /run.sh
RUN chmod a+x /run.sh

CMD [ "/run.sh" ]
