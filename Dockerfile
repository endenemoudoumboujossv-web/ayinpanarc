FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY . .
ENV PORT=8787 AYIN_DB=/data/ayinpanarc.db AYIN_WORKSPACE=/data/workspace
EXPOSE 8787
CMD ["node", "api/main.js"]
