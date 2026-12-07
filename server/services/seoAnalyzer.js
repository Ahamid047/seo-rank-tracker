import * as cheerio from "cheerio";

const STOP_WORDS = new Set([
    "the", "and", "for", "that", "this", "with", "you", "your", "from", "are",
    "was", "were", "have", "has", "had", "not", "but", "can", "all", "our",
    "out", "use", "using", "into", "more", "about", "will", "what", "when",
    "where", "which", "who", "how", "why", "they", "their", "them", "been",
    "being", "also", "than", "then", "there", "these", "those", "could",
    "would", "should", "make", "made", "like", "just", "over", "such", "only",
    "other", "some", "most", "very", "here", "each", "many", "well", "even",
    "much", "back", "get", "got", "one", "two", "new", "now", "way", "may",
    "any", "see", "its", "her", "his", "she", "him", "com", "www", "http",
    "https", "html", "page", "site", "web",
]);

export function normalizeUrl(rawUrl) {
    let cleaned = (rawUrl || "").trim();
    if (!cleaned) {
        throw new Error("URL is required");
    }
    if (!/^https?:\/\//i.test(cleaned)) {
        cleaned = `https://${cleaned}`;
    }
    const parsed = new URL(cleaned);
    if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("Only HTTP and HTTPS URLs are supported");
    }
    return parsed.toString();
}

export async function scrapeWebsite(rawUrl) {
    const url = normalizeUrl(rawUrl);
    const parsedTarget = new URL(url);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const startTime = Date.now();

    let html = "";
    let statusCode = 200;
    let finalUrl = url;

    try {
        const response = await fetch(url, {
            method: "GET",
            redirect: "follow",
            signal: controller.signal,
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 RankPilotBot/1.0",
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
            },
        });
        statusCode = response.status;
        finalUrl = response.url || url;
        html = await response.text();
    } finally {
        clearTimeout(timeout);
    }

    const loadTime = Math.max(50, Date.now() - startTime);
    const pageSize = Buffer.byteLength(html || "", "utf8");
    const $ = cheerio.load(html || "");

    const metaData = {
        title: $("title").first().text().trim(),
        description: $('meta[name="description"]').attr("content")?.trim() || "",
        canonical: $('link[rel="canonical"]').attr("href")?.trim() || "",
        robots: $('meta[name="robots"]').attr("content")?.trim() || "",
        ogTitle: $('meta[property="og:title"]').attr("content")?.trim() || "",
        ogDescription: $('meta[property="og:description"]').attr("content")?.trim() || "",
        ogImage: $('meta[property="og:image"]').attr("content")?.trim() || "",
        twitterCard: $('meta[name="twitter:card"]').attr("content")?.trim() || "",
        viewport: $('meta[name="viewport"]').attr("content")?.trim() || "",
        charset:
            $("meta[charset]").attr("charset")?.trim() ||
            $('meta[http-equiv="Content-Type"]').attr("content")?.match(/charset=([^;\s]+)/i)?.[1] ||
            "",
    };

    const h1Texts = [];
    $("h1").each((_, el) => {
        const txt = $(el).text().replace(/\s+/g, " ").trim();
        if (txt) h1Texts.push(txt);
    });

    const headings = {
        h1: $("h1").length,
        h2: $("h2").length,
        h3: $("h3").length,
        h4: $("h4").length,
        h5: $("h5").length,
        h6: $("h6").length,
        h1Texts,
    };

    let internal = 0;
    let external = 0;
    let broken = 0;

    $("a").each((_, el) => {
        const href = $(el).attr("href")?.trim();
        if (!href || href.startsWith("#") || href.startsWith("javascript:") || href.startsWith("mailto:") || href.startsWith("tel:")) {
            if (!href) broken += 1;
            return;
        }
        try {
            const resolved = new URL(href, finalUrl);
            if (resolved.hostname.replace(/^www\./, "") === parsedTarget.hostname.replace(/^www\./, "")) {
                internal += 1;
            } else {
                external += 1;
            }
        } catch {
            broken += 1;
        }
    });

    const links = {
        internal,
        external,
        broken,
        total: internal + external + broken,
    };

    let totalImages = 0;
    let withAlt = 0;
    let missingAlt = 0;
    $("img").each((_, el) => {
        totalImages += 1;
        const alt = $(el).attr("alt");
        if (alt && alt.trim().length > 0) {
            withAlt += 1;
        } else {
            missingAlt += 1;
        }
    });

    const images = { total: totalImages, missingAlt, withAlt };

    // Remove non-content elements for clean word count and keyword extraction
    const $textDom = cheerio.load(html || "");
    $textDom("script, style, noscript, svg, template").remove();
    const rawBodyText = $textDom("body").text().replace(/\s+/g, " ").trim();
    const bodyText = rawBodyText.slice(0, 3000);

    const words = rawBodyText
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2);

    const wordCount = words.length;

    const freq = new Map();
    for (const w of words) {
        if (w.length < 3 || STOP_WORDS.has(w) || /^\d+$/.test(w)) continue;
        freq.set(w, (freq.get(w) || 0) + 1);
    }

    const keywords = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([word, count]) => ({
            word,
            count,
            density: wordCount > 0 ? Number(((count / wordCount) * 100).toFixed(2)) : 0,
        }));

    return {
        url: finalUrl,
        statusCode,
        loadTime,
        pageSize,
        wordCount,
        metaData,
        headings,
        links,
        images,
        keywords,
        bodyText,
        rawBodyText,
    };
}

function clampScore(val) {
    return Math.max(0, Math.min(100, Math.round(val)));
}

export function buildDeterministicAudit(scraped) {
    const issues = [];
    let seo = 100;
    let performance = 100;
    let accessibility = 100;
    let bestPractices = 100;

    const { metaData, headings, links, images, loadTime, pageSize, wordCount, statusCode } = scraped;

    // Title checks
    if (!metaData.title) {
        seo -= 20;
        issues.push({
            severity: "critical",
            category: "Meta Tags",
            message: "Missing <title> tag",
            recommendation: "Add a descriptive, keyword-rich <title> tag between 50 and 60 characters to clearly communicate page relevance to search engines.",
            impact: "High ranking & CTR impact",
        });
    } else if (metaData.title.length < 30 || metaData.title.length > 65) {
        seo -= 8;
        issues.push({
            severity: "warning",
            category: "Meta Tags",
            message: `Title length is ${metaData.title.length} characters (optimal: 50–60)`,
            recommendation:
                metaData.title.length < 30
                    ? "Expand your page title to 50–60 characters with primary keywords and brand context."
                    : "Trim your page title under 60 characters so Google doesn't truncate it in SERPs.",
            impact: "Moderate CTR impact",
        });
    }

    // Meta description checks
    if (!metaData.description) {
        seo -= 15;
        issues.push({
            severity: "critical",
            category: "Meta Tags",
            message: "Missing meta description",
            recommendation: "Write a compelling 150–160 character meta description containing your target keyword and a clear call to action.",
            impact: "High CTR impact",
        });
    } else if (metaData.description.length < 110 || metaData.description.length > 165) {
        seo -= 6;
        issues.push({
            severity: "warning",
            category: "Meta Tags",
            message: `Meta description length is ${metaData.description.length} characters (optimal: 150–160)`,
            recommendation: "Refine your meta description to 150–160 characters to maximize search snippet visibility without truncation.",
            impact: "Moderate CTR impact",
        });
    }

    // H1 checks
    if (headings.h1 === 0) {
        seo -= 15;
        accessibility -= 10;
        issues.push({
            severity: "critical",
            category: "Content & Headings",
            message: "No H1 heading found on page",
            recommendation: "Add a single, clear <h1> heading near the top of the page that includes your primary target keyword.",
            impact: "High on-page relevance impact",
        });
    } else if (headings.h1 > 1) {
        seo -= 7;
        accessibility -= 5;
        issues.push({
            severity: "warning",
            category: "Content & Headings",
            message: `Multiple H1 headings detected (${headings.h1})`,
            recommendation: "Use exactly one <h1> tag for the main topic and demote secondary headings to <h2> or <h3>.",
            impact: "Moderate structural SEO impact",
        });
    }

    // Word count
    if (wordCount < 300) {
        seo -= 12;
        issues.push({
            severity: "warning",
            category: "Content Depth",
            message: `Low word count (${wordCount} words)`,
            recommendation: "Expand page content to at least 600–1,000 words of helpful, semantically related copy to compete effectively in organic SERPs.",
            impact: "High topical authority impact",
        });
    }

    // Canonical & Robots
    if (!metaData.canonical) {
        seo -= 7;
        bestPractices -= 8;
        issues.push({
            severity: "warning",
            category: "Technical SEO",
            message: "Missing canonical link tag",
            recommendation: 'Add <link rel="canonical" href="..." /> to prevent duplicate content issues across URL variants.',
            impact: "Moderate indexation impact",
        });
    }

    if (metaData.robots && /noindex/i.test(metaData.robots)) {
        seo -= 35;
        issues.push({
            severity: "critical",
            category: "Indexability",
            message: `Page is blocked from indexing (robots="${metaData.robots}")`,
            recommendation: 'Remove "noindex" from the robots meta tag if this page is meant to rank in search engines.',
            impact: "Critical visibility blocker",
        });
    }

    // Social & Viewport & Charset
    if (!metaData.viewport) {
        seo -= 10;
        accessibility -= 10;
        bestPractices -= 10;
        issues.push({
            severity: "critical",
            category: "Mobile Readiness",
            message: "Missing viewport meta tag",
            recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1" /> for mobile-first indexing.',
            impact: "High mobile ranking impact",
        });
    }

    if (!metaData.charset) {
        bestPractices -= 5;
        issues.push({
            severity: "info",
            category: "Technical SEO",
            message: "Missing explicit charset declaration",
            recommendation: 'Include <meta charset="utf-8" /> in the <head> to ensure proper text rendering.',
            impact: "Low technical impact",
        });
    }

    if (!metaData.ogTitle || !metaData.ogDescription || !metaData.ogImage) {
        bestPractices -= 8;
        issues.push({
            severity: "info",
            category: "Social Sharing",
            message: "Incomplete Open Graph tags",
            recommendation: "Add og:title, og:description, and og:image meta tags to improve link previews and referral traffic from social platforms.",
            impact: "Low-to-moderate traffic impact",
        });
    }

    if (!metaData.twitterCard) {
        bestPractices -= 4;
        issues.push({
            severity: "info",
            category: "Social Sharing",
            message: "Missing Twitter Card meta tag",
            recommendation: 'Add <meta name="twitter:card" content="summary_large_image" /> for richer social previews.',
            impact: "Low impact",
        });
    }

    // Images alt text
    if (images.missingAlt > 0) {
        const ratio = images.total > 0 ? images.missingAlt / images.total : 0;
        accessibility -= Math.min(30, Math.round(ratio * 35) + 5);
        seo -= Math.min(10, Math.round(ratio * 12));
        issues.push({
            severity: images.missingAlt >= 5 ? "warning" : "info",
            category: "Accessibility & Images",
            message: `${images.missingAlt} of ${images.total} images are missing alt attributes`,
            recommendation: "Add concise, descriptive alt text to all informative images to boost accessibility and Google Image search rankings.",
            impact: "Moderate accessibility & image SEO impact",
        });
    }

    // Performance checks
    if (loadTime > 5000) {
        performance -= 40;
        seo -= 10;
        issues.push({
            severity: "critical",
            category: "Performance",
            message: `Slow server/HTML response time (${(loadTime / 1000).toFixed(2)}s)`,
            recommendation: "Enable server caching/CDN, optimize backend TTFB, and defer non-critical scripts so initial response stays under 1.5s.",
            impact: "High Core Web Vitals & rank impact",
        });
    } else if (loadTime > 2500) {
        performance -= 20;
        issues.push({
            severity: "warning",
            category: "Performance",
            message: `Moderate HTML load time (${(loadTime / 1000).toFixed(2)}s)`,
            recommendation: "Reduce server response latency and enable compression (Brotli/Gzip) to reach sub-1.5s HTML load time.",
            impact: "Moderate Core Web Vitals impact",
        });
    }

    if (pageSize > 2 * 1024 * 1024) {
        performance -= 20;
        issues.push({
            severity: "warning",
            category: "Performance",
            message: `Large HTML document size (${Math.round(pageSize / 1024)} KB)`,
            recommendation: "Minify HTML, strip inline payloads, and lazy-load offscreen embeds to reduce page weight.",
            impact: "Moderate speed impact",
        });
    }

    // Internal linking
    if (links.internal < 5) {
        seo -= 6;
        issues.push({
            severity: "info",
            category: "Internal Linking",
            message: `Low internal link count (${links.internal} internal links)`,
            recommendation: "Add contextual internal links to related cornerstone pages so search crawlers distribute link equity effectively.",
            impact: "Moderate crawlability impact",
        });
    }

    // HTTPS check
    if (!scraped.url.startsWith("https://")) {
        bestPractices -= 20;
        seo -= 10;
        issues.push({
            severity: "critical",
            category: "Security",
            message: "Site is not served over HTTPS",
            recommendation: "Install an SSL/TLS certificate and redirect all HTTP traffic to HTTPS.",
            impact: "High trust & ranking factor",
        });
    }

    if (statusCode >= 400) {
        seo -= 30;
        bestPractices -= 25;
        issues.push({
            severity: "critical",
            category: "Availability",
            message: `Page returned HTTP status ${statusCode}`,
            recommendation: "Ensure the target URL returns HTTP 200 OK for crawlers and users.",
            impact: "Critical indexation blocker",
        });
    }

    const severityRank = { critical: 0, warning: 1, info: 2 };
    issues.sort((a, b) => (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3));

    const categories = {
        seo: clampScore(seo),
        performance: clampScore(performance),
        accessibility: clampScore(accessibility),
        bestPractices: clampScore(bestPractices),
    };

    const overallScore = clampScore(
        categories.seo * 0.4 +
            categories.performance * 0.25 +
            categories.accessibility * 0.15 +
            categories.bestPractices * 0.2
    );

    return {
        overallScore,
        categories,
        keywords: scraped.keywords,
        issues,
    };
}

async function maybeEnhanceWithGemini(scraped, baseline) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return baseline;

    const prompt = `You are an expert SEO analyst. Review this scraped website telemetry and return JSON matching the schema.
URL: ${scraped.url}
Load Time: ${scraped.loadTime}ms
Status Code: ${scraped.statusCode}
Page Size: ${Math.round(scraped.pageSize / 1024)}KB
Word Count: ${scraped.wordCount}
Title (${scraped.metaData.title.length} chars): "${scraped.metaData.title}"
Description (${scraped.metaData.description.length} chars): "${scraped.metaData.description}"
Canonical: "${scraped.metaData.canonical}"
Robots: "${scraped.metaData.robots}"
Viewport: "${scraped.metaData.viewport}"
Headings: H1=${scraped.headings.h1} (${JSON.stringify(scraped.headings.h1Texts)}), H2=${scraped.headings.h2}, H3=${scraped.headings.h3}
Links: internal=${scraped.links.internal}, external=${scraped.links.external}
Images: total=${scraped.images.total}, missingAlt=${scraped.images.missingAlt}
Content excerpt: ${scraped.bodyText.slice(0, 1500)}

Provide 5-12 prioritized SEO issues sorted critical first with specific, actionable optimization recommendations.`;

    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        responseMimeType: "application/json",
                        responseSchema: {
                            type: "OBJECT",
                            properties: {
                                overallScore: { type: "INTEGER" },
                                categories: {
                                    type: "OBJECT",
                                    properties: {
                                        seo: { type: "INTEGER" },
                                        performance: { type: "INTEGER" },
                                        accessibility: { type: "INTEGER" },
                                        bestPractices: { type: "INTEGER" },
                                    },
                                    required: ["seo", "performance", "accessibility", "bestPractices"],
                                },
                                issues: {
                                    type: "ARRAY",
                                    items: {
                                        type: "OBJECT",
                                        properties: {
                                            severity: { type: "STRING", enum: ["critical", "warning", "info"] },
                                            category: { type: "STRING" },
                                            message: { type: "STRING" },
                                            recommendation: { type: "STRING" },
                                        },
                                        required: ["severity", "category", "message", "recommendation"],
                                    },
                                },
                            },
                            required: ["overallScore", "categories", "issues"],
                        },
                    },
                }),
            }
        );

        if (!res.ok) return baseline;
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) return baseline;

        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed.issues) || !parsed.categories) return baseline;

        return {
            overallScore: clampScore(parsed.overallScore ?? baseline.overallScore),
            categories: {
                seo: clampScore(parsed.categories.seo ?? baseline.categories.seo),
                performance: clampScore(parsed.categories.performance ?? baseline.categories.performance),
                accessibility: clampScore(parsed.categories.accessibility ?? baseline.categories.accessibility),
                bestPractices: clampScore(parsed.categories.bestPractices ?? baseline.categories.bestPractices),
            },
            keywords: baseline.keywords,
            issues: parsed.issues.map((item) => ({
                severity: ["critical", "warning", "info"].includes(item.severity) ? item.severity : "info",
                category: item.category || "SEO",
                message: item.message,
                recommendation: item.recommendation,
                impact: item.severity === "critical" ? "High ranking impact" : item.severity === "warning" ? "Moderate ranking impact" : "Optimization tip",
            })),
        };
    } catch {
        return baseline;
    }
}

export async function analyzeWebsite(rawUrl) {
    const scraped = await scrapeWebsite(rawUrl);
    const deterministic = buildDeterministicAudit(scraped);
    const audit = await maybeEnhanceWithGemini(scraped, deterministic);

    return {
        url: scraped.url,
        statusCode: scraped.statusCode,
        loadTime: scraped.loadTime,
        pageSize: scraped.pageSize,
        wordCount: scraped.wordCount,
        metaData: scraped.metaData,
        headings: scraped.headings,
        links: scraped.links,
        images: scraped.images,
        overallScore: audit.overallScore,
        categories: audit.categories,
        keywords: audit.keywords,
        issues: audit.issues,
        status: "completed",
    };
}
