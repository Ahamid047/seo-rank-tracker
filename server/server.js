import express from "express";
import cors from "cors";
import "dotenv/config";
import connectDB from "./config/db.js";
import authRouter from "./routes/authRoutes.js";
import analysisRouter from "./routes/analysisRoutes.js";
import rankRouter from "./routes/rankRoutes.js";

const app = express();
connectDB();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => res.send("Rank Pilot SEO Server is running"));
app.get("/api/health", (req, res) => res.json({ ok: true, service: "seo-rank-tracker" }));

app.use("/api/auth", authRouter);
app.use("/api/analysis", analysisRouter);
app.use("/api/ranks", rankRouter);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
