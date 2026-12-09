# Registro

Cada carpeta es un paquete instalable en cualquier proyecto (agente, orquestador o pack de skills).

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator list
npx -y github:Marcelino2017/dev-agent-orchestrator add <paquete>
```

Para publicar uno nuevo: `node bin/orchestrator.mjs new <nombre> --kind agent|orchestrator|skills`, `npm run validate` y un pull request. Guía completa en [docs/registry.md](../docs/registry.md).
