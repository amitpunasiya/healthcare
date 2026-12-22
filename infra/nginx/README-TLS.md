# Vitlojas Nginx TLS & Admin Security Notes

1. **TLS Certificates (`/etc/nginx/certs`)**:
   - Production expects `fullchain.pem` and `privkey.pem` inside `${TLS_CERTS_DIR}` (default `./infra/nginx/certs`, gitignored for `.pem`/`.key`).
   - Provision via Let's Encrypt / Certbot or cloud ACM/Origin CA before launching `docker-compose.prod.yml`.
2. **Admin Panel Isolation (`:8443`)**:
   - `docker-compose.prod.yml` binds Admin TLS on `${ADMIN_BIND_IP:-127.0.0.1}:8443:8443` (loopback or internal WireGuard/VPC IP only).
   - `infra/nginx/admin-allowlist.conf` enforces `allow` (localhost + RFC1918 VPN subnets) + `deny all;` so public internet IPs receive HTTP `403`.
