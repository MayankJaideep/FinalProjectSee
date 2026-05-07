const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');

const indianKanoonToken = defineSecret('INDIAN_KANOON_API_TOKEN');

function applyCors(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
}

function normalizeQuery(input) {
  return String(input || '').replace(/\s+/g, ' ').trim();
}

function simplifySearchDocs(data) {
  return (data.docs || []).slice(0, 5).map((doc) => ({
    tid: doc.tid,
    title: doc.title || 'Untitled',
    headline: (doc.headline || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    docsource: doc.docsource || 'Indian Kanoon',
    publishdate: doc.publishdate || '',
    score: doc.score || 0,
  }));
}

exports.indianKanoonProxy = onRequest(
  {
    region: 'asia-south1',
    timeoutSeconds: 30,
    memory: '256MiB',
    secrets: [indianKanoonToken],
  },
  async (req, res) => {
    applyCors(res);

    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    const token = indianKanoonToken.value();
    if (!token) {
      res.status(500).json({ error: 'Indian Kanoon token is not configured.' });
      return;
    }

    const path = req.path || req.originalUrl || '';
    const wantsDoc = /\/doc\/?$/.test(path);
    const wantsSearch = !wantsDoc;

    try {
      if (wantsDoc) {
        const docId = normalizeQuery(req.query.docId || req.body?.docId);
        if (!docId) {
          res.status(400).json({ error: 'docId is required.' });
          return;
        }

        const url = `https://api.indiankanoon.org/doc/${encodeURIComponent(docId)}/`;
        const response = await fetch(url, {
          headers: {
            Authorization: `Token ${token}`,
            Accept: 'application/json',
          },
        });

        if (!response.ok) {
          const detail = await response.text();
          res.status(response.status).json({ error: detail.slice(0, 300) });
          return;
        }

        const data = await response.json();
        res.json({
          tid: data.tid,
          title: data.title || 'Untitled',
          docsource: data.docsource || 'Indian Kanoon',
          doc: typeof data.doc === 'string' ? data.doc : '',
        });
        return;
      }

      const query = normalizeQuery(req.query.q || req.query.query || req.body?.query || req.body?.q);
      const pagenum = Number(req.query.pagenum || req.body?.pagenum || 0);
      const doctypes = normalizeQuery(req.query.doctypes || req.body?.doctypes);

      if (!query) {
        res.status(400).json({ error: 'query is required.' });
        return;
      }

      const params = new URLSearchParams({
        formInput: query,
        pagenum: String(Number.isFinite(pagenum) ? pagenum : 0),
      });
      if (doctypes) params.set('doctypes', doctypes);

      const response = await fetch(`https://api.indiankanoon.org/search/?${params.toString()}`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${token}`,
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        const detail = await response.text();
        res.status(response.status).json({ error: detail.slice(0, 300) });
        return;
      }

      const data = await response.json();
      res.json({
        found: data.found || 0,
        docs: simplifySearchDocs(data),
      });
    } catch (error) {
      logger.error('Indian Kanoon proxy failed', error);
      res.status(500).json({ error: error?.message || 'Indian Kanoon proxy failed.' });
    }
  }
);
