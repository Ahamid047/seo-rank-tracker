import express from "express";
import auth from "../middleware/auth.js";
import {
    addRank,
    deleteRank,
    getRankById,
    getRanks,
    refreshRank,
    toggleRankActive,
    toggleRecommendationStatus,
} from "../controllers/rankController.js";

const rankRouter = express.Router();

rankRouter.use(auth);
rankRouter.get("/", getRanks);
rankRouter.post("/", addRank);
rankRouter.get("/:id", getRankById);
rankRouter.post("/:id/refresh", refreshRank);
rankRouter.patch("/:id/toggle", toggleRankActive);
rankRouter.patch("/:id/recommendations/:index", toggleRecommendationStatus);
rankRouter.delete("/:id", deleteRank);

export default rankRouter;
