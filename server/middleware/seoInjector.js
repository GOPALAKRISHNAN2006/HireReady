const { getSeoMetadataForPath, getPreRenderedBodyForPath } = require('../config/seoRoutes');

/**
 * Escapes attribute values for safe HTML rendering
 */
function escapeHtmlAttr(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Injects route-specific SEO metadata and pre-rendered HTML body
 * into an HTML template string.
 * @param {string} htmlTemplate - Raw HTML index template string
 * @param {string} reqPath - Request path (e.g. /interview-questions/react)
 * @returns {string} Injected HTML content
 */
function injectSeoMetadata(htmlTemplate, reqPath) {
  if (!htmlTemplate || typeof htmlTemplate !== 'string') {
    return htmlTemplate;
  }

  const cleanPath =
    !reqPath || reqPath === '/' ? '/' : String(reqPath).split(/[?#]/)[0].replace(/\/+$/, '') || '/';

  const meta = getSeoMetadataForPath(cleanPath);
  const routeBodyHtml = getPreRenderedBodyForPath(cleanPath);

  // 1. Remove any legacy/static SEO head tags to avoid duplicates
  let cleanedHtml = htmlTemplate
    .replace(/<!--\s*Primary SEO Metadata[\s\S]*?<!--\s*Twitter Card Metadata[^>]*-->/gi, '')
    .replace(/<title>[^<]*<\/title>/gi, '')
    .replace(/<meta\s+name=["']description["'][^>]*\/?>/gi, '')
    .replace(/<meta\s+name=["']robots["'][^>]*\/?>/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*\/?>/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*\/?>/gi, '')
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*\/?>/gi, '');

  // Keep WebSite structured data strictly on the homepage per Google Site Names guidelines
  if (cleanPath !== '/') {
    cleanedHtml = cleanedHtml.replace(
      /<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
      (fullMatch, jsonContent) => {
        try {
          const parsed = JSON.parse(jsonContent);
          if (Array.isArray(parsed['@graph'])) {
            const filteredGraph = parsed['@graph'].filter(node => node['@type'] !== 'WebSite');
            if (filteredGraph.length === parsed['@graph'].length) {
              return fullMatch;
            }
            const updated = { ...parsed, '@graph': filteredGraph };
            return `<script type="application/ld+json">\n    ${JSON.stringify(updated, null, 2).replace(/\n/g, '\n    ')}\n    </script>`;
          }
        } catch {
          return fullMatch;
        }
        return fullMatch;
      }
    );
  }

  // 2. Construct the single, fresh SEO head block
  const seoHeadTags = `
    <!-- Primary SEO Metadata (Server-Injected) -->
    <title>${escapeHtmlAttr(meta.title)}</title>
    <meta name="description" content="${escapeHtmlAttr(meta.description)}" />
    <meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />
    <link rel="canonical" href="${escapeHtmlAttr(meta.canonical)}" />

    <!-- Open Graph Metadata -->
    <meta property="og:site_name" content="HireReady" />
    <meta property="og:title" content="${escapeHtmlAttr(meta.ogTitle || meta.title)}" />
    <meta property="og:description" content="${escapeHtmlAttr(meta.ogDescription || meta.description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtmlAttr(meta.ogUrl || meta.canonical)}" />
    <meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />

    <!-- Twitter Card Metadata -->
    <meta name="twitter:card" content="${escapeHtmlAttr(meta.twitterCard || 'summary_large_image')}" />
    <meta name="twitter:title" content="${escapeHtmlAttr(meta.ogTitle || meta.title)}" />
    <meta name="twitter:description" content="${escapeHtmlAttr(meta.ogDescription || meta.description)}" />
    <meta name="twitter:image" content="${escapeHtmlAttr(meta.twitterImage || meta.ogImage)}" />
`;

  // 3. Inject head tags (replace placeholder if present, or before </head>)
  if (cleanedHtml.includes('<!-- SEO_META_TAGS -->')) {
    cleanedHtml = cleanedHtml.replace('<!-- SEO_META_TAGS -->', seoHeadTags);
  } else if (cleanedHtml.includes('</head>')) {
    cleanedHtml = cleanedHtml.replace('</head>', `${seoHeadTags}\n  </head>`);
  } else {
    cleanedHtml = `${seoHeadTags}\n${cleanedHtml}`;
  }

  // 4. Inject route-specific body HTML (replace placeholder if present, or inside <div id="root">)
  if (cleanedHtml.includes('<!-- SEO_BODY_CONTENT -->')) {
    cleanedHtml = cleanedHtml.replace('<!-- SEO_BODY_CONTENT -->', routeBodyHtml || '');
  } else if (routeBodyHtml && cleanedHtml.includes('<div id="root">')) {
    cleanedHtml = cleanedHtml.replace(
      /<div id="root">[\s\S]*?<\/div>(\s*<\/body>)/i,
      `<div id="root">\n${routeBodyHtml}\n    </div>\n  </body>`
    );
  }

  return cleanedHtml;
}

module.exports = {
  injectSeoMetadata,
  escapeHtmlAttr,
};
