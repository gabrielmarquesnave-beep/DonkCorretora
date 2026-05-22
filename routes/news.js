/**
 * routes/news.js — Endpoints públicos de notícias (sem auth)
 */
const express = require('express');
const { getNews } = require('../services/news');

const router = express.Router();

router.get('/news/:category', async (req, res) => {
  const cat = req.params.category;
  if (!['market', 'brasil'].includes(cat)) {
    return res.status(400).json({ error: 'category inválida' });
  }
  try {
    const items = await getNews(cat);
    res.json({ items, category: cat, ts: Date.now() });
  } catch (err) {
    console.error('[news]', err);
    res.status(500).json({ error: 'Erro ao buscar notícias', items: [] });
  }
});

module.exports = router;
