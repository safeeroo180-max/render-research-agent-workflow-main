
import express from "express";
import multer from "multer";
import crypto from "node:crypto";

const app = express();
const PORT = process.env.PORT || 10000;

const API_KEY = process.env.MUSICGPT_API_KEY;
const APP_TOKEN = process.env.SHAMTUR_APP_TOKEN;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 80 * 1024 * 1024 }
});

async function musicGPT(path, options = {}) {
  const response = await fetch(
    `https://api.musicgpt.com/api/public${path}`,
    {
      ...options,
      headers: {
        Authorization: API_KEY,
        ...options.headers
      },
      signal: AbortSignal.timeout(120000)
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || data.error_message ||
      `MusicGPT HTTP ${response.status}`
    );
  }

  return data;
}

app.get("/", (req, res) => {
  res.json({
    success: true,
    service: "SHAMTUR AI SERVER",
    status: "online"
  });
});

app.post(
  "/api/convert",
  (req, res, next) => {
    if (
      !APP_TOKEN ||
      req.get("x-shamtur-token") !== APP_TOKEN
    ) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }
    next();
  },
  upload.single("audio"),
  async (req, res) => {
    try {
      if (!API_KEY) {
        return res.status(503).json({
          success: false,
          message: "MusicGPT API key missing"
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Audio file required"
        });
      }

      const allowed = [
        "audio/mpeg",
        "audio/wav",
        "audio/ogg",
        "audio/flac",
        "audio/mp4",
        "audio/aac",
        "audio/aiff",
        "audio/webm",
        "audio/x-ms-wma"
      ];

      if (!allowed.includes(req.file.mimetype)) {
        return res.status(400).json({
          success: false,
          message: "Unsupported audio format"
        });
      }

      const duration = req.body.duration || "04:00";
      const style = req.body.style || "Levantine Arabic pop";
      const voice = req.body.voice || "male";

      if (!["01:00", "04:00"].includes(duration)) {
        return res.status(400).json({
          success: false,
          message: "Invalid duration"
        });
      }

      const sha256 = crypto
        .createHash("sha256")
        .update(req.file.buffer)
        .digest("hex");

      // 1. Reserve upload
      const reservation = await musicGPT("/v2/upload_audio", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          filename: req.file.originalname,
          content_type: req.file.mimetype,
          size_bytes: req.file.size,
          sha256,
          conversion_type: "REMIX"
        })
      });

      if (
        !reservation.upload_id ||
        !reservation.upload_url ||
        !reservation.fields
      ) {
        throw new Error("Invalid upload reservation");
      }

      // 2. Upload to signed storage
      const form = new FormData();

      for (const [key, value] of Object.entries(
        reservation.fields
      )) {
        form.append(key, String(value));
      }

      form.append(
        "file",
        new Blob([req.file.buffer], {
          type: req.file.mimetype
        }),
        req.file.originalname
      );

      const storage = await fetch(reservation.upload_url, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(120000)
      });

      if (!storage.ok) {
        throw new Error("Storage upload failed");
      }

      // 3. Complete and preprocess
      await musicGPT(
        `/v2/upload_audio/${encodeURIComponent(
          reservation.upload_id
        )}/complete/pre-process?wait_seconds=30`,
        { method: "POST" }
      );

      // 4. Start Remix V2
      const prompt =
        `Create a polished ${style} song. ` +
        `Preferred vocal style: ${voice}. ` +
        `Target duration: ${duration}. ` +
        `Preserve the original vocal character where possible.`;

      const result = await musicGPT("/v2/Remix", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({
          upload_id: reservation.upload_id,
          prompt,
          title: "SHAMTUR AI STUDIO PRO",
          generate_album_cover: true,
          lyrics_timestamps: true
        })
      });

      return res.json({
        success: true,
        message: "Music generation submitted",
        task_id: result.task_id,
        conversion_id_1: result.conversion_id_1,
        conversion_id_2: result.conversion_id_2,
        status: result.status,
        eta: result.eta
      });

    } catch (error) {
      console.error("SHAMTUR ERROR:", error);

      return res.status(502).json({
        success: false,
        message: error.message
      });
    }
  }
);

app.use((error, req, res, next) => {
  console.error(error);
  res.status(400).json({
    success: false,
    message: error.message || "Request failed"
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("SHAMTUR AI SERVER RUNNING");
});
