// Reference prompt & schema used by server/services/seoAnalyzer.js for Gemini structured output

export interface ScrapedSeoData {
    url: string;
    loadTime: number;
    statusCode: number;
    pageSize: number;
    wordCount: number;
    bodyText: string;
    metaData: {
        title: string;
        description: string;
        canonical: string;
        robots: string;
        ogTitle: string;
        ogDescription: string;
        ogImage: string;
        twitterCard: string;
        viewport: string;
        charset: string;
    };
    headings: {
        h1: number;
        h2: number;
        h3: number;
        h4: number;
        h5: number;
        h6: number;
        h1Texts: string[];
    };
    links: {
        internal: number;
        external: number;
        total: number;
    };
    images: {
        total: number;
        missingAlt: number;
        withAlt: number;
    };
}

export const buildSeoPrompt = (scrapedData: ScrapedSeoData) => `You are an expert SEO analyst. Analyze the following website data and provide a comprehensive SEO audit.

Website URL: ${scrapedData.url}
Load Time: ${scrapedData.loadTime}ms
Status Code: ${scrapedData.statusCode}
Page Size: ${Math.round(scrapedData.pageSize / 1024)}KB
Word Count: ${scrapedData.wordCount}
Title: "${scrapedData.metaData.title}" (${scrapedData.metaData.title.length} chars)
Description: "${scrapedData.metaData.description}" (${scrapedData.metaData.description.length} chars)
H1: ${scrapedData.headings.h1} (texts: ${JSON.stringify(scrapedData.headings.h1Texts)})
Links: internal=${scrapedData.links.internal}, external=${scrapedData.links.external}
Images: total=${scrapedData.images.total}, missingAlt=${scrapedData.images.missingAlt}
PAGE CONTENT: ${scrapedData.bodyText}`;
