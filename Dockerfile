FROM nginxinc/nginx-unprivileged:1.27-alpine
USER root
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/
COPY styles /usr/share/nginx/html/styles
COPY vendor /usr/share/nginx/html/vendor
COPY assets /usr/share/nginx/html/assets
COPY src /usr/share/nginx/html/src
# Autorise uniquement l'import map présente dans index.html (empreinte calculée à la construction)
RUN apk add --no-cache openssl >/dev/null \
 && H=$(sed -n 's/.*<script type="importmap">\(.*\)<\/script>.*/\1/p' /usr/share/nginx/html/index.html | tr -d '\n' | openssl dgst -sha256 -binary | openssl base64 -A) \
 && test -n "$H" && sed -i "s#__IMPORTMAP_HASH__#sha256-$H#" /etc/nginx/conf.d/default.conf \
 && chmod -R a+rX /usr/share/nginx/html && nginx -t
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=3s CMD wget -qO- http://127.0.0.1:8080/sante || exit 1
