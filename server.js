
import express from "express";

const app = express();
const PORT = process.env.PORT || 10000;

app.get("/", (req, res) => {
  res.json({
    success: true,
    service: "SHAMTUR AI SERVER",
    status: "online"
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("SHAMTUR AI SERVER RUNNING");
});
