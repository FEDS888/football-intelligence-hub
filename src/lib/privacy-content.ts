// Text of the privacy policy page (/privacy). Keep it in step with what the code actually does:
// accounts (Supabase), favorites, My Team, AI rate limiting by IP in memory, language in localStorage.

export const PRIVACY_CONTACT = "fedsplatform@gmail.com";
export const PRIVACY_UPDATED = "2026-12-12";

type Section = { title: string; body: string[] };

export const PRIVACY: Record<"ar" | "en", { title: string; intro: string; sections: Section[] }> = {
  ar: {
    title: "سياسة الخصوصية",
    intro: "الصفحة دي بتشرح FEDS بيجمع إيه من بياناتك، وبيستخدمها في إيه، وإزاي تتحكم فيها. باختصار: تقدر تستخدم الموقع كله من غير حساب، ولو عملت حساب بنحفظ أقل حاجة محتاجينها، ومش بنبيع بياناتك ولا بنعرض إعلانات.",
    sections: [
      { title: "مين احنا", body: [
        "FEDS (Football Elite Data Systems) موقع تحليلات كرة قدم مستقل. لأي سؤال أو طلب عن بياناتك ابعت على {contact}.",
      ] },
      { title: "لو بتستخدم الموقع من غير حساب", body: [
        "مش بنطلب منك أي بيانات شخصية.",
        "اللغة اللي بتختارها بتتحفظ في متصفحك بس (localStorage)، ومش بتوصلنا.",
        "شركة الاستضافة (Cloudflare) بتتعامل مع بيانات تقنية زي عنوان الـ IP ونوع المتصفح عشان توصّل الصفحات وتحمي الموقع من الهجمات.",
        "بنستخدم عنوان الـ IP في ذاكرة السيرفر بس عشان نحدد عدد طلبات تحليلات الذكاء الاصطناعي لكل زائر، ومش بنحفظه في أي قاعدة بيانات.",
        "مفيش إعلانات، ومفيش أدوات تتبّع أو إحصائيات زيارات.",
      ] },
      { title: "لو عملت حساب", body: [
        "الإيميل وكلمة السر. كلمة السر بتتحفظ مشفّرة عند Supabase، واحنا مش بنشوفها.",
        "الفرق المفضلة اللي بتعلّم عليها.",
        "رقم فريقك في الفانتازي (FPL Team ID) والتعديلات اللي بتحفظها في \"تشكيلتي\" (التبديلات والكابتن والـ chip).",
        "جلسة تسجيل الدخول بتتحفظ في متصفحك عشان متدخلش كل مرة.",
        "بنستخدم البيانات دي بس عشان نشغّل مميزات الحساب، ومش بنبيعها ولا بنديها لحد يعمل بيها دعاية.",
      ] },
      { title: "الشركات اللي بتساعدنا", body: [
        "Supabase: قاعدة البيانات والحسابات، وسيرفراتها في فرانكفورت بألمانيا.",
        "Cloudflare: استضافة الموقع.",
        "خدمة إرسال الإيميل (زي Resend): بتبعت إيميل تأكيد الحساب واسترجاع كلمة السر بس.",
        "بيانات الكورة جاية من الفانتازي الرسمية (FPL) ومن ESPN، والسيرفر بتاعنا هو اللي بيطلبها. لما تجيب فريقك في \"تشكيلتي\"، السيرفر بيطلب من FPL بيانات الفريق العامة بالرقم اللي كتبته.",
        "تحليلات الذكاء الاصطناعي بتتعمل عند Google (Gemini) أو Anthropic، وبنبعتلهم بيانات كورة بس، مش بياناتك الشخصية.",
      ] },
      { title: "نقل البيانات برّه مصر", body: [
        "بيانات الحسابات متخزّنة عند Supabase في ألمانيا (الاتحاد الأوروبي). وانت بتعمل الحساب بتعلّم على خانة موافقة صريحة إن بياناتك تتخزّن عند الشركات دي برّه مصر عشان نقدر نشغّل الحساب، وبنسجّل وقت الموافقة دي مع حسابك.",
      ] },
      { title: "بنحتفظ بالبيانات لحد إمتى", body: [
        "طول ما حسابك موجود. لما تمسح حسابك، الإيميل والفرق المفضلة والتشكيلة بيتمسحوا على طول، وممكن يفضل أثر تقني بسيط في سجلات الشركات اللي فوق لفترة قصيرة.",
      ] },
      { title: "حقوقك", body: [
        "تقدر تمسح حسابك وكل بياناته في أي وقت من صفحة \"حسابي\".",
        "لو عايز نسخة من بياناتك أو تصحيح حاجة فيها، ابعت على {contact}.",
      ] },
      { title: "الأطفال", body: [
        "لو سنّك أقل من 18 سنة، اسأل أهلك قبل ما تعمل حساب.",
      ] },
      { title: "التغييرات", body: [
        "لو غيّرنا حاجة في السياسة دي هنحدّث الصفحة وتاريخ آخر تعديل.",
      ] },
    ],
  },
  en: {
    title: "Privacy policy",
    intro: "This page explains what FEDS collects, what it is used for, and how you control it. In short: you can use the whole site without an account; if you create one we keep the minimum we need, we don't sell your data and we don't show ads.",
    sections: [
      { title: "Who we are", body: [
        "FEDS (Football Elite Data Systems) is an independent football analytics site. For any question or request about your data, email {contact}.",
      ] },
      { title: "Using the site without an account", body: [
        "We don't ask for any personal information.",
        "Your language choice is stored in your browser only (localStorage) and is not sent to us.",
        "Our host (Cloudflare) processes technical data such as your IP address and browser type to deliver pages and protect the site from attacks.",
        "We use your IP address in server memory only, to limit AI analysis requests per visitor. We don't store it in any database.",
        "No ads, no tracking and no visitor analytics tools.",
      ] },
      { title: "If you create an account", body: [
        "Your email and password. The password is stored encrypted by Supabase and we never see it.",
        "The teams you mark as favorites.",
        "Your FPL Team ID and the changes you save in My Team (transfers, captain, chip).",
        "Your sign-in session is kept in your browser so you don't have to sign in every time.",
        "We use this only to run account features. We don't sell it or share it for advertising.",
      ] },
      { title: "Services we use", body: [
        "Supabase: database and accounts, with servers in Frankfurt, Germany.",
        "Cloudflare: hosting.",
        "An email delivery service (such as Resend): only for account confirmation and password reset emails.",
        "Football data comes from Fantasy Premier League (FPL) and ESPN and is requested by our server. When you load your team in My Team, our server asks FPL for that team ID's public data.",
        "AI analysis runs on Google (Gemini) or Anthropic. We send them football data only, not your personal data.",
      ] },
      { title: "Data stored outside Egypt", body: [
        "Account data is stored by Supabase in Germany (EU). When you create an account you tick a box explicitly agreeing to your data being stored with these providers outside Egypt so we can run your account, and we record the time of that consent with your account.",
      ] },
      { title: "How long we keep data", body: [
        "As long as your account exists. When you delete your account, your email, favorites and team are deleted straight away; brief technical traces may remain in the providers' logs for a short time.",
      ] },
      { title: "Your rights", body: [
        "You can delete your account and all its data at any time from the My account page.",
        "To get a copy of your data or correct it, email {contact}.",
      ] },
      { title: "Children", body: [
        "If you are under 18, ask a parent or guardian before creating an account.",
      ] },
      { title: "Changes", body: [
        "If we change this policy we will update this page and its last-updated date.",
      ] },
    ],
  },
};
