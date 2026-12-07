import mongoose from "mongoose";

const analysisSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        url: { type: String, required: true, trim: true },
        overallScore: { type: Number, default: 0 },
        status: { type: String, enum: ["processing", "completed", "failed"], default: "completed" },
        loadTime: { type: Number, default: 0 },
        pageSize: { type: Number, default: 0 },
        wordCount: { type: Number, default: 0 },
        statusCode: { type: Number, default: 200 },
        categories: {
            seo: { type: Number, default: 0 },
            performance: { type: Number, default: 0 },
            accessibility: { type: Number, default: 0 },
            bestPractices: { type: Number, default: 0 },
        },
        metaData: {
            title: { type: String, default: "" },
            description: { type: String, default: "" },
            canonical: { type: String, default: "" },
            robots: { type: String, default: "" },
            ogTitle: { type: String, default: "" },
            ogDescription: { type: String, default: "" },
            ogImage: { type: String, default: "" },
            twitterCard: { type: String, default: "" },
            viewport: { type: String, default: "" },
            charset: { type: String, default: "" },
        },
        headings: {
            h1: { type: Number, default: 0 },
            h2: { type: Number, default: 0 },
            h3: { type: Number, default: 0 },
            h4: { type: Number, default: 0 },
            h5: { type: Number, default: 0 },
            h6: { type: Number, default: 0 },
            h1Texts: [{ type: String }],
        },
        links: {
            internal: { type: Number, default: 0 },
            external: { type: Number, default: 0 },
            broken: { type: Number, default: 0 },
            total: { type: Number, default: 0 },
        },
        images: {
            total: { type: Number, default: 0 },
            missingAlt: { type: Number, default: 0 },
            withAlt: { type: Number, default: 0 },
        },
        keywords: [
            {
                word: { type: String },
                count: { type: Number },
                density: { type: Number },
            },
        ],
        issues: [
            {
                severity: { type: String, enum: ["critical", "warning", "info"], default: "info" },
                category: { type: String },
                message: { type: String },
                recommendation: { type: String },
                impact: { type: String, default: "" },
            },
        ],
        errorMessage: { type: String, default: "" },
    },
    { timestamps: true }
);

const Analysis = mongoose.model("Analysis", analysisSchema);

export default Analysis;
