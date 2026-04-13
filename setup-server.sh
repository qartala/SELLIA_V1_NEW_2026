#!/usr/bin/env bash
# setup-server.sh — Configuración inicial del servidor Ubuntu 22.04 para Sellia
set -e

echo "========================================"
echo "  Sellia — Configuración del servidor"
echo "========================================"

# 1. Actualizar sistema
echo ""
echo "[1/6] Actualizando paquetes del sistema..."
apt-get update -y
apt-get upgrade -y

# 2. Instalar Docker (script oficial)
echo ""
echo "[2/6] Instalando Docker..."
if command -v docker &>/dev/null; then
    echo "      Docker ya está instalado, omitiendo."
else
    curl -fsSL https://get.docker.com | sh
    systemctl enable docker
    systemctl start docker
    echo "      Docker instalado correctamente."
fi

# 3. Instalar docker-compose-plugin
echo ""
echo "[3/6] Instalando docker-compose-plugin..."
apt-get install -y docker-compose-plugin
echo "      docker compose versión: $(docker compose version)"

# 4. Instalar Nginx
echo ""
echo "[4/6] Instalando Nginx..."
apt-get install -y nginx
systemctl enable nginx
systemctl start nginx
echo "      Nginx instalado y activo."

# 5. Instalar Certbot
echo ""
echo "[5/6] Instalando Certbot y plugin para Nginx..."
apt-get install -y certbot python3-certbot-nginx
echo "      Certbot instalado correctamente."

# 6. Crear directorio de la aplicación
echo ""
echo "[6/6] Creando directorio /app/sellia..."
mkdir -p /app/sellia
echo "      Directorio creado."

echo ""
echo "========================================"
echo "  ¡Configuración completada con éxito!"
echo "========================================"
echo ""
echo "Próximos pasos:"
echo "  1. Copia el código del proyecto en /app/sellia/"
echo "  2. Crea el archivo /app/sellia/.env.production basándote en .env.production.example"
echo "  3. Copia nginx.conf a /etc/nginx/sites-available/sellia y actívalo:"
echo "       cp /app/sellia/nginx.conf /etc/nginx/sites-available/sellia"
echo "       ln -s /etc/nginx/sites-available/sellia /etc/nginx/sites-enabled/sellia"
echo "       nginx -t && systemctl reload nginx"
echo "  4. Obtén el certificado SSL con Certbot:"
echo "       certbot --nginx -d TU_DOMINIO"
echo "  5. Levanta la aplicación con Docker Compose:"
echo "       cd /app/sellia && docker compose up -d --build"
echo ""
