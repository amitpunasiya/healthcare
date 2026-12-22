# VITLOJAS – UNIVERSAL HOSTING PROVIDER COMPARISON (INDIA DEPLOYMENT)

**Date:** 2026-12-21  
**Target Workload:** `14` active Docker production containers (`postgres:16-alpine` hosting `8` logical DBs, `redis:7-alpine`, `rabbitmq:3.13-management`, `8` Node 20 microservices, `api-gateway`, `frontend`, `admin`, `nginx` TLS proxy) + AWS S3 Mumbai (`ap-south-1`) private object storage.  
**Minimum Required Spec:** `4 vCPU / 8 GB RAM (with 2 GB swap) / 80 GB NVMe SSD`  
**Recommended Launch Spec:** **`4–6 vCPU / 16 GB RAM / 160 GB NVMe SSD / 4+ TB Transfer`**  
**Note on Costs:** Figures reflect public reference tier benchmarks checked for India deployment (excluding Indian `18%` GST where billed directly by foreign USD providers and excluding S3/SMS/Razorpay usage fees). Zero hosting has been purchased.

---

## 1. Hosting Categories Evaluated

| Category | Best Stage for VITLOJAS | Advantages | Limitations |
|---|---|---|---|
| **1. Unmanaged Budget KVM VPS** *(e.g. Hostinger India KVM)* | Cost-sensitive Single-Node Launch / Initial Live Pilot | Lowest INR cost (`~₹1,100–₹2,400/mo` promo for `4 vCPU / 16 GB / 200 GB NVMe`), INR billing, Mumbai DC | Upfront multi-year billing for lowest rate; steep renewal pricing; no native managed PG/Redis or instant horizontal LB |
| **2. Developer Cloud VPS** *(e.g. DigitalOcean Bangalore, Vultr Mumbai, Linode/Akamai Mumbai)* | **Best Balance for Production Launch & Early Scaling** | Flexible hourly/monthly billing (`$40–$96/mo`), clean VPC private networking, volume snapshots, zero lock-in, optional Managed PostgreSQL add-on later | USD billing + forex/18% GST; slightly higher per-GB RAM cost than long-term KVM promos |
| **3. Managed Cloud Infrastructure** *(e.g. AWS Mumbai `ap-south-1` EC2/ECS + RDS + ElastiCache + ALB)* | Post-Product-Market-Fit / Hospital & Compliance Scale | Native Multi-AZ Managed PostgreSQL RDS, single-region `ap-south-1` private VPC traffic directly to S3 Mumbai & SES, SOC2/ISO compliance | Highest complexity & monthly cost (`~₹7,500–₹20,000+/mo` once Multi-AZ RDS + EC2 + ALB combined); overkill for `< 100 MB` launch DB |

*(Why **Hetzner** is excluded as primary host: Hetzner operates exclusively in Europe/US — no India datacenter — adding ~`120–170ms` round-trip latency for Indian OTP, Razorpay webhooks, patient geolocation, and real-time Socket.IO.)*

---

## 2. Side-by-Side India Provider Comparison Matrix

| Criterion | DigitalOcean *(Bangalore `blr1`)* | Vultr *(Mumbai `bom`)* | Linode / Akamai *(Mumbai)* | Hostinger VPS *(Mumbai KVM 4)* | AWS Mumbai *(`ap-south-1` EC2 / Lightsail + RDS)* |
|---|---|---|---|---|---|
| **India Region & Latency** | Bangalore (`~15–30ms` pan-India; ~15ms to Mumbai S3) | **Mumbai** (`<10ms` to Razorpay/S3 Mumbai) | **Mumbai** (`<10ms` to Mumbai APIs & S3) | **Mumbai** (`<15ms` pan-India) | **Mumbai `ap-south-1`** (`<2ms` private backbone to S3 & SES) |
| **Docker & Compose v2** | Full root Ubuntu/Debian + native Docker Engine / Compose v2 | Full root Linux + Docker Compose v2 | Full root Linux + Docker Compose v2 | Full KVM kernel virtualization + Docker Compose v2 | Native Linux on EC2/Lightsail (ECS/EKS optional later) |
| **16 GB Launch Tier Spec & Cost** | `8 vCPU / 16 GB / 320 GB` (~`$96/mo` / ~`₹8,200`) or `4 vCPU / 8 GB` (`$48/mo` min tier) | `4 vCPU / 8 GB / 160 GB NVMe` (`$48/mo` min tier; higher 16 GB plans scale linearly) | `4 vCPU / 8 GB` (`$40/mo` ~`₹3,350`) • `6 vCPU / 16 GB` (~`$77–$96/mo`) | **KVM 4 (`4 vCPU / 16 GB / 200 GB NVMe`, 16 TB):** promo `~₹1,099–₹2,399/mo` upfront multi-month | Lightsail/EC2 `4 vCPU / 16 GB` (~`$80–$120/mo`); RDS Single-AZ PG starts ~`₹2,500–₹5,000+/mo` |
| **PostgreSQL 16 Support** | Self-hosted container or Managed PG 16 (`~$15+/mo` entry) | Self-hosted container or Managed PG (`$15+/mo` entry) | Self-hosted container or Akamai Managed PG (`$15+/mo` entry) | Self-hosted Docker PG 16 only (no managed PG service) | Self-hosted on EC2 or Managed Amazon RDS PostgreSQL 16 |
| **Reliability & Backups** | Weekly/daily droplet snapshots (`+20–30%`) + Vitlojas `backup-all.sh` to S3 | Automated snapshots + Vitlojas `backup-all.sh` to S3 | Automated backups + Vitlojas `backup-all.sh` to S3 | Weekly snapshot included + Vitlojas `backup-all.sh` to S3 | EBS snapshots + RDS Multi-AZ automated PITR |
| **Security & Firewall** | Cloud Firewall + VPC + WireGuard + Nginx `:8443` allowlist | Cloud Firewall + VPC + Nginx allowlist | Cloud Firewall + VLAN + Nginx allowlist | Hostinger firewall (`ufw` + Nginx allowlist) | Security Groups + Private Subnets + IAM roles (zero static S3 keys on EC2) |
| **Future Scalability** | **High:** 1-click Managed DB + Load Balancer + private multi-node VPC | **High:** Private VPC + Load Balancers + Managed DB | **High:** NodeBalancers + Managed PG + Block Storage | **Moderate:** Vertical upgrades only (`KVM 8`), manual multi-node networking | **Highest:** Auto-Scaling Groups, ALB, Multi-AZ RDS, ElastiCache |

---

## 3. Provider-Agnostic Recommendation Path

Because VITLOJAS runs identically across any Docker Compose v2 Linux host via [deploy-universal.sh](file:///d:/Healthcare/infra/scripts/deploy-universal.sh) (`8` logical DBs stay portable via `pg_dump`/`pg_restore`), migration between providers takes **< 30 minutes** (`backup-all.sh` + S3 bucket reuse):

1. **Lean Budget Launch (`₹1,200–₹3,500/mo` host):** Choose **Hostinger KVM 4 Mumbai (`4 vCPU / 16 GB / 200 GB NVMe`)** if comfortable with upfront billing & `backup-all.sh` daily S3 offsite sync, OR **Linode/Akamai Mumbai** / **Vultr Mumbai** (`4 vCPU / 8 GB + 2 GB swap` minimum at `$40–$48/mo`) for zero multi-year lock-in.
2. **Production Sweet Spot (`$48–$96/mo`):** **DigitalOcean Bangalore** or **Vultr/Linode Mumbai** (`16 GB RAM`) for flexible monthly billing, Cloud Firewalls, VPCs, and clean transition to Managed PostgreSQL when traffic grows.
3. **Enterprise / Multi-AZ Scale Phase:** Migrate stateful `db_*` to **AWS RDS `ap-south-1`** + **ElastiCache** + multi-node Gateway/workers on ECS/EC2 without modifying application code (`DATABASE_URL` & `REDIS_URL` swap cleanly in `.env`).
