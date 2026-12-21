const EMOTIONS = ['calm', 'joy', 'curious', 'care', 'support', 'friendly'];

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'На сервере не задан GEMINI_API_KEY. Добавь его в Variables / Environment Variables проекта.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    const baseSystem = typeof body.system === 'string' && body.system.trim()
      ? body.system.slice(0, 1500)
      : 'Ты — Лучик, тёплый ИИ-спутник поддержки в приложении OPORA. Отвечай по-русски, коротко (2–5 предложений) и бережно.';

    const systemText = `${baseSystem}
В самом конце ответа ОБЯЗАТЕЛЬНО добавь на отдельной строке тег своей эмоции строго в формате [EMOTION:код], где код — одно из: calm (спокойствие), joy (радость), curious (любопытство/вопрос), care (забота/сочувствие), support (поддержка/настрой), friendly (дружелюбие).`;

    const contents = [];
    for (const m of messages) {
      if (!m || typeof m.content !== 'string' || !m.content.trim()) continue;
      contents.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content.slice(0, 2000) }]
      });
    }

    if (!contents.length) {
      return res.status(400).json({ error: 'Пустое сообщение' });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: {
          temperature: 0.75,
          maxOutputTokens: 420
        }
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 429) {
        return res.status(429).json({
          error: 'Превышен бесплатный лимит запросов. Подожди минуту и попробуй снова.'
        });
      }
      const msg = data?.error?.message || `Ошибка Gemini API (${response.status})`;
      return res.status(502).json({ error: msg });
    }

    const rawReply = data?.candidates?.[0]?.content?.parts
      ?.map(p => p.text || '')
      .join('')
      .trim() || '';

    let emotion = body.crisis ? 'care' : 'calm';
    const match = rawReply.match(/\[EMOTION:\s*([a-z]+)\s*\]\s*$/i);
    if (match && EMOTIONS.includes(match[1].toLowerCase())) {
      emotion = match[1].toLowerCase();
    }

    const reply = rawReply
      .replace(/\[EMOTION:\s*[a-z]+\s*\]/gi, '')
      .trim() || 'Я рядом. Мне важно понять, как ты сейчас — можешь переформулировать чуть иначе?';

    return res.status(200).json({ reply, emotion });
  } catch (err) {
    return res.status(500).json({
      error: 'Внутренняя ошибка сервера. Попробуй ещё раз чуть позже.'
    });
  }
}
