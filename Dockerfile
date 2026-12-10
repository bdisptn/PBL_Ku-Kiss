FROM php:8.3-apache-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends libonig-dev libpq-dev \
    && docker-php-ext-install -j"$(nproc)" mbstring pdo_pgsql \
    && php -m | grep -qi '^fileinfo$' \
    && a2dismod -f mpm_event mpm_worker || true \
    && rm -f /etc/apache2/mods-enabled/mpm_event.* /etc/apache2/mods-enabled/mpm_worker.* \
    && a2enmod mpm_prefork headers rewrite \
    && printf '%s\n' \
        '<Directory /var/www/html>' \
        '    Options -Indexes +FollowSymLinks' \
        '    AllowOverride All' \
        '    Require all granted' \
        '</Directory>' \
        '<DirectoryMatch "^/var/www/html/(config|koneksi|storage|database|scripts|admin/includes|\.git)(/|$)">' \
        '    Require all denied' \
        '</DirectoryMatch>' \
        '<FilesMatch "^\.">' \
        '    Require all denied' \
        '</FilesMatch>' \
        > /etc/apache2/conf-available/kukiss.conf \
    && a2enconf kukiss \
    && printf '%s\n' \
        'upload_max_filesize=10M' \
        'post_max_size=12M' \
        > /usr/local/etc/php/conf.d/uploads.ini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /var/www/html

COPY . /var/www/html/

RUN cp /var/www/html/config/config.example.php /var/www/html/config/config.php \
    && mkdir -p \
        /var/www/html/storage/evidence \
        /var/www/html/storage/feedback \
        /var/www/html/storage/payments \
        /var/www/html/public/uploads \
    && chown -R www-data:www-data \
        /var/www/html/storage \
        /var/www/html/public/uploads \
    && find /var/www/html/storage /var/www/html/public/uploads -type d -exec chmod 0750 {} \; \
    && find /var/www/html/storage /var/www/html/public/uploads -type f -exec chmod 0640 {} \;

COPY docker/entrypoint.sh /usr/local/bin/kukiss-entrypoint
RUN chmod +x /usr/local/bin/kukiss-entrypoint

ENTRYPOINT ["kukiss-entrypoint"]
CMD ["apache2-foreground"]

EXPOSE 80
