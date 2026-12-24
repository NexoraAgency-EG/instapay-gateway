export const siteUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
