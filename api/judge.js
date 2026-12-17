// محكمة الصحاب — دالة القاضي على Vercel
// المفتاح بييجي من متغيرات البيئة GROQ_API_KEY أو GEMINI_API_KEY بس، وممنوع يتحط أي مفتاح حقيقي في الكود.

function clean(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function buildPrompt(body) {
  var accused = clean(body.accused, 60);
  var charge = clean(body.charge, 300);
  var appealCount = Math.max(0, Math.min(20, parseInt(body.appealCount, 10) || 0));
  var statements = (Array.isArray(body.statements) ? body.statements : [])
    .slice(0, 12)
    .map(function (s) {
      s = s || {};
      var type = s.type === "دفاع" ? "دفاع" : "اتهام";
      return "- " + clean(s.name, 60) + " (" + type + "): " + clean(s.text, 400);
    })
    .filter(function (line) { return line.length > 12; });

  var lines = [
    "انت القاضي حماصه في «محكمة الصحاب»، محكمة هزار بين صحاب. احكم بالمصري البسيط المضحك، زي قاضي جد قوي بس القضية تافهة ومضحكة.",
    "المتهم: " + accused,
    "التهمة: " + charge,
    statements.length ? "أقوال الصحاب:\n" + statements.join("\n") : "مافيش أقوال من الصحاب، احكم على التهمة نفسها.",
    "",
    "قواعد مهمة:",
    "- الهزار خفيف ولطيف: ممنوع الشتايم أو الإهانة أو الإحراج الحقيقي لأي حد.",
    "- العقوبة هزار خفيفة ومضحكة وممكن تتنفذ بين الصحاب، زي يجيب عصير للكل أو يغني أغنية، وممنوع أي عقوبة مؤذية أو مكلفة.",
    "- اذكر أسماء الصحاب اللي اتكلموا في حيثيات الحكم لو موجودين، وعلّق على كلامهم بخفة دم.",
    "- الحكم يا «مذنب» يا «براءة»، ومقياس الخطورة من 1 ل 10 على حسب خطورة التهمة المضحكة.",
    "- الحيثيات من 3 ل 5 جمل بالمصري، مضحكة وواضحة."
  ];
  if (appealCount > 0) {
    lines.push(
      "- ده استئناف رقم " + appealCount + ": المتهم مش عاجبه الحكم اللي فات وبيطعن فيه. ممكن تثبّت الحكم أو تقلبه على حسب أقوال الصحاب، بس خليك أضحك من المرة اللي فاتت وعلّق على الاستئناف نفسه بخفة دم."
    );
  }
  lines.push(
    "",
    "رد بصيغة JSON بس، من غير أي كلام قبلها أو بعدها، بالشكل ده بالظبط:",
    '{"verdict":"مذنب","reasoning":"حيثيات الحكم بالمصري","punishment":"العقوبة الهزار","danger":7}'
  );
  return lines.join("\n");
}

function parseVerdict(text) {
  if (!text) return null;
  var match = String(text).match(/\{[\s\S]*\}/);
  if (!match) return null;
  var data;
  try { data = JSON.parse(match[0]); } catch (e) { return null; }
  var verdict = String(data.verdict || "").trim();
  if (verdict.indexOf("براءة") !== -1 || /innocent|not guilty/i.test(verdict)) verdict = "براءة";
  else verdict = "مذنب";
  var reasoning = clean(data.reasoning, 1200);
  var punishment = clean(data.punishment, 300);
  if (!reasoning) return null;
  if (verdict === "براءة" && !punishment) punishment = "المتهم بريء، واللي اتهمه هو اللي يعزم الكل على عصير.";
  if (!punishment) punishment = "يجيب عصير للصحاب كلهم.";
  var danger = parseInt(data.danger, 10);
  if (isNaN(danger)) danger = 5;
  danger = Math.max(1, Math.min(10, danger));
  return { verdict: verdict, reasoning: reasoning, punishment: punishment, danger: danger };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "الطريقة دي مش مسموحة، اطلب الحكم من التطبيق." });
  }

  var body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  if (!clean(body.accused, 60) || !clean(body.charge, 300)) {
    return res.status(400).json({ error: "اكتب اسم المتهم والتهمة الأول عشان المحكمة تبدأ." });
  }

  var geminiKey = process.env.GEMINI_API_KEY;
  var groqKey = process.env.GROQ_API_KEY;
  if (!geminiKey && !groqKey) {
    return res.status(503).json({
      error: "القاضي لسه مش مفعّل على الموقع. صاحب الموقع محتاج يحط مفتاح خدمة الذكاء الاصطناعي في إعدادات الموقع الأول، وبعدها المحكمة هتشتغل على طول."
    });
  }

  var prompt = buildPrompt(body);
  try {
    var response;
    if (geminiKey) {
      var model = process.env.GEMINI_MODEL || "gemini-flash-latest";
      response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.9, maxOutputTokens: 1024 }
          })
        }
      );
    } else {
      response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + groqKey },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.9,
          max_tokens: 1024
        })
      });
    }
    var data = await response.json().catch(function () { return null; });
    if (!response.ok) {
      if (response.status === 429) {
        return res.status(429).json({
          error: "حدود خدمة الذكاء الاصطناعي المجانية خلصت دلوقتي، والقاضي واخد استراحة. القضايا المحفوظة عندك لسه شغالة، وجرّب محاكمة جديدة بعد شوية."
        });
      }
      var detail = data && data.error && data.error.message;
      return res.status(502).json({
        error: "خدمة القاضي ردت بخطأ" + (detail ? " (" + detail + ")" : "") +
          ". اتأكد إن مفتاح الخدمة سليم وإن النموذج متاح، وجرّب تاني."
      });
    }
    var text = "";
    if (geminiKey) {
      var parts = data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts || [];
      text = parts.map(function (p) { return p.text || ""; }).join("").trim();
    } else if (data && data.choices && data.choices[0] && data.choices[0].message) {
      text = String(data.choices[0].message.content || "").trim();
    }
    var verdict = parseVerdict(text);
    if (!verdict) {
      return res.status(502).json({ error: "القاضي ما عرفش يطلع حكم المرة دي، دوس «احكم يا قاضي!» تاني." });
    }
    return res.status(200).json(verdict);
  } catch (err) {
    return res.status(502).json({ error: "ما قدرتش أوصل للقاضي دلوقتي، اتأكد من النت وجرّب تاني." });
  }
};
