/**
 * Deckle UI MCP server — free tier.
 *
 * Serves the 12 free MIT core components (source, usage, install commands) and
 * the 8 editorial design rules. Pro blocks are listed by title and summary only;
 * their source code is never bundled in this package or returned by any tool.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { CATALOG, DESIGN_RULES, MCP_TOOLS, SITE, TOKENS, TYPE_SPECIMENS, } from "./data/catalog.js";
const INSTRUCTIONS = [
    "Deckle UI is an editorial React UI library: warm cream stock (#FAF8F3), hairline borders (#E4DDD0), ink black (#1C1917), a deep forest accent (#1E3F35) and one terracotta highlight (#B45339).",
    "It ships 12 free MIT core components (install with `npx shadcn@latest add @deckle/<name>` after registering the `@deckle` namespace) and 8 Pro blocks sold as a one-time lifetime pass.",
    "Always call get_design_rules before generating UI with this library and follow the 8 house rules.",
    "Typical flow: search_components or list_components to find a component, get_component for its source and usage example, get_install_snippet for setup.",
    "Pro blocks are metadata only in this free server. Never claim to have Pro source; point the user to the lifetime pass at " +
        SITE.pricingUrl +
        ".",
].join(" ");
const READ_ONLY = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
};
const CATEGORIES = ["All", "Actions", "Controls", "Navigation", "Content", "Overlay", "Feedback"];
function textResult(value) {
    return {
        content: [
            {
                type: "text",
                text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
            },
        ],
    };
}
function errorResult(message) {
    return {
        isError: true,
        content: [{ type: "text", text: JSON.stringify({ error: message }) }],
    };
}
function normalise(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/^@deckle\//, "")
        .replace(/\s+/g, " ");
}
function findEntry(name) {
    const needle = normalise(name);
    return CATALOG.find((entry) => {
        const title = normalise(entry.title);
        const shortTitle = title.replace(/\s*\(.*\)$/, "");
        return entry.name === needle || title === needle || shortTitle === needle || entry.number === needle;
    });
}
function summaryOf(entry) {
    return {
        name: entry.name,
        title: entry.title,
        tier: entry.tier,
        category: entry.category,
        number: entry.number,
        summary: entry.summary,
        tags: entry.tags,
        install: entry.tier === "free" ? entry.install : null,
        sourceIncluded: entry.sourceIncluded,
    };
}
const freeNames = CATALOG.filter((entry) => entry.tier === "free").map((entry) => entry.name);
const proNames = CATALOG.filter((entry) => entry.tier === "pro").map((entry) => entry.name);
const listShape = {
    category: z
        .enum(CATEGORIES)
        .optional()
        .describe('Optional category filter: "Actions", "Controls", "Navigation", "Content", "Overlay", "Feedback". Omit or pass "All" for everything.'),
    tier: z
        .enum(["free", "all"])
        .optional()
        .describe('"free" (default) lists the 12 free MIT core components with source available. "all" also lists the 8 Pro blocks — metadata only, never source.'),
};
const getShape = {
    name: z
        .string()
        .min(1)
        .describe('Component name, e.g. "button", "command-bar", "Dialog" or "editorial-pricing-matrix". Free names return full source; Pro names return metadata only.'),
};
const searchShape = {
    query: z
        .string()
        .min(1)
        .describe('What you need, in a word or two — e.g. "toast", "search palette", "pricing", "focus trap", "input error".'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(20)
        .optional()
        .describe("Maximum results to return (default 8, max 20)."),
};
const installShape = {
    component: z
        .string()
        .optional()
        .describe('Optional free component name, e.g. "button". Omit to get the full setup (registry config, all 12 install commands, MCP client snippets).'),
};
export function createServer() {
    const server = new McpServer({ name: "deckle-ui", version: "1.0.0" }, { instructions: INSTRUCTIONS });
    // ── 1. list_components ───────────────────────────────────────────────
    server.registerTool("list_components", {
        title: "List Deckle UI components",
        description: "List the 12 free MIT core components of Deckle UI (name, title, category, summary, install command) with optional category filter. Pass tier=\"all\" to also list the 8 Pro blocks — Pro entries are metadata only and never include source. " +
            "Use get_component next to fetch source and usage for a free component.",
        inputSchema: listShape,
        annotations: { ...READ_ONLY, title: "List Deckle UI components" },
    }, (args) => {
        const tier = args.tier ?? "free";
        const category = args.category ?? "All";
        const entries = CATALOG.filter((entry) => (tier === "all" ? true : entry.tier === "free") &&
            (category === "All" || entry.category === category));
        return textResult({
            library: SITE.name,
            total: entries.length,
            tier,
            category,
            note: "Free entries include full source via get_component. Pro entries are metadata only — Pro source is never served by this free MCP server.",
            components: entries.map(summaryOf),
        });
    });
    // ── 2. get_component ─────────────────────────────────────────────────
    server.registerTool("get_component", {
        title: "Get a Deckle UI component",
        description: "Fetch one Deckle UI component. For the 12 free MIT core components this returns the complete TypeScript source files, a copy-ready usage example, the install command, dependency list and accessibility notes. For a Pro block it returns metadata only (title, one-line summary, lifetime pass link) — Pro source is never included.",
        inputSchema: getShape,
        annotations: { ...READ_ONLY, title: "Get a Deckle UI component" },
    }, (args) => {
        const entry = findEntry(args.name);
        if (!entry) {
            return errorResult(`Unknown component "${args.name}". Free core: ${freeNames.join(", ")}. Pro blocks (metadata only): ${proNames.join(", ")}.`);
        }
        if (entry.tier === "pro" || !entry.sourceIncluded) {
            return textResult({
                name: entry.name,
                title: entry.title,
                tier: "pro",
                category: entry.category,
                number: entry.number,
                summary: entry.summary,
                tags: entry.tags,
                install: null,
                sourceIncluded: false,
                message: entry.proNote ??
                    "Pro source is not included in the free Deckle UI MCP server.",
                lifetimePass: {
                    priceUsd: SITE.proPriceUsd,
                    regularPriceUsd: SITE.regularPriceUsd,
                    url: SITE.pricingUrl,
                    includes: "All 8 Pro blocks and every Pro block released later. One-time payment.",
                },
                liveDemo: `${SITE.url}/#pro`,
            });
        }
        return textResult({
            name: entry.name,
            title: entry.title,
            tier: "free",
            category: entry.category,
            number: entry.number,
            summary: entry.summary,
            tags: entry.tags,
            install: entry.install,
            registryJson: `${SITE.url}/r/${entry.name}.json`,
            prerequisites: "React 19, Tailwind CSS v4, clsx, tailwind-merge, lucide-react. Register the @deckle namespace in components.json once — call get_install_snippet for the exact files.",
            accessibility: entry.a11y,
            example: entry.example,
            files: entry.files,
            note: "Source files use the @/lib/utils cn() helper and semantic Tailwind tokens from the Deckle theme (paper, ink, line, forest, terracotta).",
        });
    });
    // ── 3. search_components ─────────────────────────────────────────────
    server.registerTool("search_components", {
        title: "Search Deckle UI components",
        description: "Search Deckle UI components by need or keyword — e.g. \"toast\", \"search palette\", \"pricing\", \"focus trap\". Searches the 12 free core components and the 8 Pro block titles/summaries. Results say whether source is included (free) or metadata only (Pro).",
        inputSchema: searchShape,
        annotations: { ...READ_ONLY, title: "Search Deckle UI components" },
    }, (args) => {
        const terms = normalise(args.query).split(" ").filter(Boolean);
        if (terms.length === 0) {
            return errorResult("query is empty. Pass a word or two, e.g. \"toast\" or \"pricing\".");
        }
        const limit = args.limit ?? 8;
        const scored = CATALOG.map((entry) => {
            const title = entry.title.toLowerCase();
            const haystack = [
                entry.name,
                entry.title,
                entry.summary,
                entry.category,
                entry.tags.join(" "),
                entry.keywords.join(" "),
                entry.tier,
            ]
                .join(" ")
                .toLowerCase();
            let score = 0;
            for (const term of terms) {
                if (!haystack.includes(term))
                    return null;
                score += entry.name.includes(term) || title.includes(term) ? 3 : 1;
            }
            return { entry, score };
        })
            .filter((item) => item !== null)
            .sort((a, b) => b.score - a.score)
            .slice(0, limit);
        return textResult({
            query: args.query,
            count: scored.length,
            note: "Free results include source via get_component. Pro results are metadata only.",
            results: scored.map(({ entry }) => summaryOf(entry)),
        });
    });
    // ── 4. get_design_rules ──────────────────────────────────────────────
    server.registerTool("get_design_rules", {
        title: "Get the Deckle UI design rules (anti-slop)",
        description: "Return the 8 Deckle UI house rules against generic \"AI slop\" interfaces, the colour tokens (hex + CSS variable), and the three type families. Call this before generating or reviewing any UI with Deckle UI.",
        inputSchema: {},
        annotations: { ...READ_ONLY, title: "Get the Deckle UI design rules (anti-slop)" },
    }, () => {
        return textResult({
            library: SITE.name,
            usage: "Apply these rules before writing markup or Tailwind classes. When a request conflicts with a rule (neon gradients, glassmorphism, emoji headings, bouncy motion), follow the rule and say why.",
            houseRules: DESIGN_RULES,
            colourTokens: TOKENS.map((token) => ({
                name: token.name,
                token: token.token,
                hex: token.hex,
                use: token.use,
            })),
            typography: TYPE_SPECIMENS.map((specimen) => ({
                family: specimen.family,
                role: specimen.role,
                detail: specimen.detail,
            })),
            cssThemeUsage: "Components read from Tailwind v4 theme tokens such as bg-paper, text-ink, border-line, bg-forest, text-terracotta, font-display, font-sans and font-mono. The @deckle registry items declare these tokens in cssVars.theme.",
            motion: "160–260ms, ease-out cubic-bezier(0.22, 0.61, 0.36, 1), opacity and transform only. Respect prefers-reduced-motion.",
            contrast: "Body text ≥ 4.5:1. Never place terracotta small text on forest; use a light tint like #e9b48b on dark surfaces. Focus rings stay visible (2px terracotta or forest ring).",
        });
    });
    // ── 5. get_install_snippet ───────────────────────────────────────────
    server.registerTool("get_install_snippet", {
        title: "Get Deckle UI install and MCP snippets",
        description: "Return copy-ready setup snippets for Deckle UI: the components.json registry namespace, `npx shadcn@latest add @deckle/<name>` commands for the free core, the registry JSON URL, and MCP client configuration for Claude Code, Cursor and Claude Desktop. Pro blocks cannot be installed from the free registry.",
        inputSchema: installShape,
        annotations: { ...READ_ONLY, title: "Get Deckle UI install and MCP snippets" },
    }, (args) => {
        const registryConfig = JSON.stringify({ registries: { "@deckle": SITE.registryUrl } }, null, 2);
        const mcpJson = JSON.stringify({
            mcpServers: {
                "deckle-ui": {
                    command: "npx",
                    args: ["-y", "github:joviseo/deckle-ui-mcp"],
                },
            },
        }, null, 2);
        const mcpSection = [
            "## Connect the free MCP server",
            "",
            "Claude Code (run once):",
            "```bash",
            "claude mcp add deckle-ui -- npx -y github:joviseo/deckle-ui-mcp",
            "```",
            "",
            "Cursor (~/.cursor/mcp.json) and Claude Desktop (claude_desktop_config.json):",
            "```json",
            mcpJson,
            "```",
            "",
            `Tools: ${MCP_TOOLS.map((tool) => tool.name).join(", ")}. Pro source is never served.`,
        ].join("\n");
        if (args.component) {
            const entry = findEntry(args.component);
            if (!entry) {
                return errorResult(`Unknown component "${args.component}". Free core: ${freeNames.join(", ")}.`);
            }
            if (entry.tier === "pro" || !entry.sourceIncluded) {
                return textResult([
                    `# ${entry.title} is a Pro block`,
                    "",
                    "Pro blocks are not part of the free registry and cannot be installed with `@deckle/...`.",
                    `They ship with the Deckle Pro lifetime pass — $${SITE.proPriceUsd} one-time early-bird (regular $${SITE.regularPriceUsd}): ${SITE.pricingUrl}`,
                    "",
                    "This free MCP server never returns Pro source code.",
                ].join("\n"));
            }
            return textResult([
                `# Install ${entry.title}`,
                "",
                "1. Add the Deckle namespace to components.json (once per project):",
                "",
                "```json",
                registryConfig,
                "```",
                "",
                "2. Add the component:",
                "",
                "```bash",
                entry.install ?? `npx shadcn@latest add @deckle/${entry.name}`,
                "```",
                "",
                `Registry JSON: ${SITE.url}/r/${entry.name}.json`,
                `Target: components/ui/deckle/ — requires React 19 + Tailwind CSS v4.`,
                "",
                mcpSection,
            ].join("\n"));
        }
        const commands = freeNames.map((name) => `npx shadcn@latest add @deckle/${name}`);
        return textResult([
            "# Deckle UI — free core setup",
            "",
            "1. Register the @deckle namespace in components.json:",
            "",
            "```json",
            registryConfig,
            "```",
            "",
            "2. Add components (pick any, or run all twelve):",
            "",
            "```bash",
            ...commands,
            "```",
            "",
            `Registry index: ${SITE.url}/r/registry.json`,
            "Requires React 19, Tailwind CSS v4 and the dependencies clsx, tailwind-merge, lucide-react.",
            "Files land in components/ui/deckle/ and lib/utils.ts.",
            "",
            "## Pro blocks",
            "",
            `Pro blocks (${proNames.join(", ")}) are not part of the free registry. They ship with the Deckle Pro lifetime pass: ${SITE.pricingUrl}`,
            "",
            mcpSection,
        ].join("\n"));
    });
    return server;
}
