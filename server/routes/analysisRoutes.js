import express from "express";
import auth from "../middleware/auth.js";
import {
    createAnalysis,
    deleteAnalysis,
    getAnalyses,
    getAnalysisById,
} from "../controllers/analysisController.js";

const analysisRouter = express.Router();

analysisRouter.use(auth);
analysisRouter.post("/", createAnalysis);
analysisRouter.get("/", getAnalyses);
analysisRouter.get("/:id", getAnalysisById);
analysisRouter.delete("/:id", deleteAnalysis);

export default analysisRouter;
