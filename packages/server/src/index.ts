import express from "express";
import cors from "cors";
import { ZodError } from "zod";
import type { ModelClient } from "@rp/engine";
import { config } from "./config.js";
import { AnthropicModelClient } from "./adapters/AnthropicModelClient.js";
import { SubscriptionModelClient } from "./adapters/SubscriptionModelClient.js";
import { FileRepository } from "./adapters/FileRepository.js";
import { createScenesRouter } from "./routes/scenes.js";
import { createCharactersRouter } from "./routes/characters.js";

function main() {
  const repo = new FileRepository(config.dataDir);

  // Choix de la source des modèles (port ModelClient). Le cœur ignore tout de ce choix.
  let model: ModelClient;
  if (config.modelProvider === "subscription") {
    console.log("  Source modèles : ABONNEMENT (Claude Agent SDK, via ta connexion Claude).");
    model = new SubscriptionModelClient();
  } else {
    if (!config.anthropicApiKey) {
      console.warn(
        "\n⚠️  MODEL_PROVIDER=api mais ANTHROPIC_API_KEY absente — les tours échoueront.\n",
      );
    }
    console.log("  Source modèles : API (clé Anthropic, facturée au token).");
    model = new AnthropicModelClient(config.anthropicApiKey);
  }

  const app = express();
  app.use(cors()); // local uniquement ; ouvre la porte au dev Vite
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      modelProvider: config.modelProvider,
      hasKey: Boolean(config.anthropicApiKey),
      dataDir: config.dataDir,
    });
  });

  app.use("/api", createScenesRouter({ repo, model }));
  app.use("/api", createCharactersRouter({ repo }));

  // Gestion d'erreurs centralisée.
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _next: express.NextFunction,
    ) => {
      if (err instanceof ZodError) {
        res.status(400).json({ error: "Requête invalide", details: err.issues });
        return;
      }
      const status =
        typeof (err as { status?: unknown }).status === "number"
          ? (err as { status: number }).status
          : 500;
      const message = err instanceof Error ? err.message : String(err);
      if (status !== 500) {
        res.status(status).json({ error: message });
        return;
      }
      console.error("[server] erreur :", message);
      res.status(500).json({ error: message });
    },
  );

  app.listen(config.port, () => {
    console.log(`\n  Moteur RP — serveur sur http://localhost:${config.port}`);
    console.log(`  Données : ${config.dataDir}\n`);
  });
}

main();
