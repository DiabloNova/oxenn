# بازبینی آمادگی فنی و محصولی OXENN

**نسخه:** 1.0  
**تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱  
**وضعیت:** بازبینی ایستای مخزن انجام شد؛ آمادگی runtime و انتشار تأیید نشده است  
**مخزن:** DiabloNova/oxenn  
**شاخه مرجع بررسی:** main  
**Commit بررسی‌شده:** 58370ac8792a9b7e5d5ad2de9b3660c66334c757  
**شاخه مستندات:** docs/business-preseed-phase-0

## ۱. خلاصه مدیریتی

این بازبینی برای به‌روزرسانی شواهد Engineering Baseline و جلوگیری از ادعاهای نادرست در مستندات سرمایه‌گذاری انجام شد. بررسی مستقیم ساختار و فایل‌های مخزن در commit مشخص انجام شد؛ اما محیط اجرایی برای نصب وابستگی‌ها، اجرای تست، build، اتصال به پایگاه داده یا بررسی deployment در اختیار این مرحله نبود.

**نتیجه:** تعریف محصول و بخشی از زیرساخت‌های عمومی در مخزن وجود دارند، اما شواهد فعلی برای اعلام آمادگی کامل MVP، عرضه تجاری سرتاسری یا عملکرد عملیاتی همه سرویس‌ها کافی نیست. چند جریان مهم در سطح زیرساخت یا صفحه نمایشی باقی مانده‌اند و بعضی مسیرهای تحلیل در شرایطی از شبیه‌سازی استفاده می‌کنند.

این نتیجه به معنی بی‌ارزش بودن کدهای موجود نیست؛ بلکه مرز میان زیرساخت قابل استفاده، قابلیت جزئی، جریان کامل محصول و رفتار زنده را مشخص می‌کند.

## ۲. دامنه و روش بازبینی

### ۲.۱ مبنای بررسی

- HEAD شاخه main: 58370ac8792a9b7e5d5ad2de9b3660c66334c757
- HEAD شاخه docs/business-preseed-phase-0 در آغاز بازبینی: 16560ece1a9afc07087e72984dff9ebea7ed5546
- مقایسه GitHub نشان داد شاخه مستندات یک commit جلوتر و صفر commit عقب‌تر از main است.
- ۱۴ فایل قبلی شاخه فقط مستندات کسب‌وکار بودند؛ هیچ کد، schema یا migration محصولی در آن commit تغییر نکرده بود.

### ۲.۲ روش

- بازخوانی درخت کامل مخزن در commit مشخص.
- بازخوانی Product Specification، Engineering Baseline، MVP Baseline و نقشه‌های معماری.
- بررسی مستقیم مسیرهای API، لایه احراز هویت، سرویس‌های تحلیل، schemaهای پایگاه داده و صفحات مرتبط.
- بررسی نام و محتوای تست‌های مرتبط و وضعیت‌های CI قابل مشاهده در GitHub.

### ۲.۳ محدودیت‌ها

در این مرحله موارد زیر اجرا یا بررسی نشده‌اند:
- نصب وابستگی‌ها و اجرای pnpm test، typecheck، lint یا build.
- اجرای تست‌های integration یا end-to-end در پایگاه داده کنترل‌شده.
- اتصال به staging/production، بررسی داده زنده یا اعمال migration.
- تأیید RLS مؤثر در پایگاه داده مستقر.
- تأیید اعتبارنامه، دسترس‌پذیری و رفتار providerهای خارجی در محیط عملیاتی.
- بررسی امنیتی مستقل یا آزمون بار.

بنابراین «repository-verified» در این سند فقط به رفتار قابل مشاهده در کد و تست‌های موجود اشاره دارد، نه به اثبات رفتار runtime یا production.

## ۳. جمع‌بندی وضعیت قابلیت‌ها

| حوزه | وضعیت بر اساس شواهد مخزن | نتیجه قابل اتکا |
|---|---|---|
| هویت، نشست و عضویت Workspace | زیرساخت موجود؛ بخشی از رفتار در تست‌ها پوشش داده شده | زیرساخت پایه موجود است؛ اثبات runtime و RLS مستقر نشده |
| Free Audit | احراز هویت سروری، محدودیت مصرف، خزش تک‌صفحه‌ای و تست اختصاصی دیده شد | مسیر مخزن از نظر احراز هویت repository-verified؛ live deployment تأیید نشده |
| Technical SEO | احراز هویت و امکان فراخوانی Firecrawl وجود دارد؛ fallback شبیه‌سازی و امتیازهای ثابت نیز وجود دارند | HYBRID/MOCK در برخی مسیرها؛ ارزیابی زنده و قابل اتکا اثبات نشده |
| Competitive Analysis | اعتبارسنجی URL و احراز هویت وجود دارد؛ fallback قطعی شبیه‌سازی و ذخیره‌سازی best-effort دیده شد | خروجی می‌تواند synthetic باشد؛ گزارش مبتنی بر داده واقعی رقبا اثبات نشده |
| AI Visibility | Registry در صورت عدم انتخاب صریح Gemini و نبود کلید معتبر به Mock بازمی‌گردد | وضعیت مسیر عملیاتی وابسته به فراخوانی واقعی و پیکربندی است؛ LIVE تأیید نشده |
| Service Catalog و Entitlement | بخشی از مدل subscription و quota در persistence وجود دارد؛ marketplace دارای plan/usage ثابت و درون‌حافظه‌ای است | مدل مستقل SKU و entitlement کامل و authoritative اثبات نشده |
| Offer و PIP | مدل canonical و جریان نسخه‌دار Offer/PIP در schema و مسیرهای بررسی‌شده پیدا نشد | شکاف اصلی دامنه MVP |
| Product Value & Competitiveness | جدول/سرویس رقبا و recommendations وجود دارند؛ جریان کامل assessment و اتصال شواهد ناقص است | زیرساخت جزئی؛ محصول end-to-end اثبات نشده |
| Growth Plan، Task و Outcome | مدل canonical و چرخه کامل در schema بررسی‌شده یافت نشد؛ صفحات Planning placeholder هستند | جریان اصلی بهبود و پیگیری هنوز اثبات نشده |
| بازار، جغرافیا و Benchmark زمینه‌ای | مسیر مستقل end-to-end برای Geo-Market Intelligence در بررسی حاضر یافت نشد | نامشخص/ناقص |
| AI Infrastructure | خط محصول جداگانه در نقشه محصول تعریف شده است | آمادگی عملیاتی یا عرضه آن در این بازبینی بررسی و تأیید نشده |

## ۴. یافته‌های فنی با شواهد مستقیم

### ۴.۱ احراز هویت Free Audit — اصلاح یک یافته قدیمی

در main فعلی، تابع POST در src/app/api/v1/audit/free/route.ts ابتدا authorizeApiRequest را اجرا می‌کند و فقط پس از موفقیت آن، بدنه درخواست، سهمیه و عملیات خزش را پردازش می‌کند.

authorizeApiRequest در src/services/auth/authorization.ts هویت را از getSession سروری دریافت می‌کند و به هدرهای ارسالی کاربر برای تعیین user یا tenant اعتماد نمی‌کند.

تست اختصاصی tests/unit/features/audit/free-audit.test.ts موارد زیر را پوشش می‌دهد:
- درخواست ناشناس پیش از quota و crawl با 401 رد می‌شود.
- مسیر authenticated از HttpCrawlProvider استفاده می‌کند.
- سهمیه کاربر و ظرفیت سراسری، idempotency، محدودیت اندازه بدنه و رفتار خطا بررسی می‌شوند.

**نتیجه:** ادعای قدیمی Engineering Baseline مبنی بر نبود احراز هویت در Free Audit با کد فعلی main سازگار نیست و نباید به‌عنوان نقص فعلی تکرار شود. این مسیر در سطح repository دارای شواهد احراز هویت و تست است؛ وضعیت production و پایگاه داده مستقر همچنان UNKNOWN است.

### ۴.۲ Technical SEO — خروجی ترکیبی با fallback شبیه‌سازی

در src/app/api/v1/optimization/technical/route.ts:
- مسیر از authorizeApiRequest استفاده می‌کند.
- در صورت نبود یا placeholder بودن FIRECRAWL_API_KEY، مسیر mock فعال می‌شود.
- اگر فراخوانی Firecrawl شکست بخورد، کد به heuristic شبیه‌سازی‌شده بازمی‌گردد.
- بخشی از امتیازها ثابت هستند؛ برای نمونه perfScore برابر 27، accessScore برابر 23، mobileScore برابر 18 و seoScore برابر 9 مقداردهی شده‌اند و برخی شاخص‌ها صرفاً از HTTPS یا قواعد ساده اثر می‌گیرند.

**نتیجه:** وجود فراخوانی provider به‌تنهایی به معنی تحلیل کامل و evidence-based نیست. خروجی این مسیر در وضعیت فعلی می‌تواند ترکیبی یا شبیه‌سازی‌شده باشد. تا زمان تفکیک آشکار LIVE/MOCK/HYBRID و اتصال امتیازها به اندازه‌گیری‌های واقعی، نباید آن را تحلیل زنده و دقیق فنی معرفی کرد.

### ۴.۳ Competitive Analysis — fallback مصنوعی و ذخیره‌سازی غیرالزامی

در src/app/api/v1/analysis/competitive/route.ts:
- احراز هویت و اعتبارسنجی مقصد URLها دیده می‌شود.
- در صورت شکست تولید پاسخ LLM یا نامعتبر بودن JSON، داده‌های deterministic simulation برای مزیت‌ها، شکاف‌ها و فرصت‌ها ساخته می‌شوند.
- بخشی از marketInsights نیز به‌صورت ثابت در payload قرار می‌گیرد.
- ذخیره در competitive_analyses به‌صورت best-effort انجام می‌شود؛ خطای ذخیره‌سازی مانع بازگرداندن پاسخ نمی‌شود.

**نتیجه:** پاسخ موفق API الزاماً به معنی تحلیل واقعی رقبا یا ثبت پایدار نتیجه نیست. وضعیت provider، منشأ هر finding و موفقیت persistence باید در قرارداد خروجی روشن شود؛ خروجی fallback نباید به‌عنوان مشاهده واقعی عرضه شود.

### ۴.۴ AI Visibility — پیش‌فرض Mock در Registry

در src/services/ai/ai-visibility-provider.ts، متد AIVisibilityProviderRegistry.getProvider فقط در صورت درخواست صریح providerType برابر gemini و وجود GOOGLE_AI_API_KEY، provider مربوط به Gemini را انتخاب می‌کند؛ در غیر این صورت MockAIVisibilityProvider برمی‌گرداند.

**نتیجه:** هر مسیری که از این Registry استفاده کند، بدون انتخاب صریح و پیکربندی معتبر، خروجی Mock خواهد داشت. در این بازبینی اتصال end-to-end همه مسیرهای AI Visibility به provider واقعی و محیط عملیاتی اثبات نشده است.

### ۴.۵ Service Marketplace و entitlement

در src/features/billing/services/subscription-service.ts، زیرساختی برای tenantSubscriptions، tenantQuotas و creditTransactions وجود دارد.

اما در src/services/dashboard-services/index.ts:
- workspacePlans یک Map درون‌حافظه‌ای است.
- چند workspace و plan از پیش seed شده‌اند.
- usage برای سرویس‌ها با مقادیر ثابت تولید می‌شود.
- getWorkspacePlan برای شناسه ناشناخته به free بازمی‌گردد.

صفحه src/app/[locale]/dashboard/services/page.tsx داده marketplace را از همین لایه دریافت می‌کند.

**نتیجه:** داده‌های نمایش‌داده‌شده در marketplace به‌تنهایی سند entitlement یا مصرف واقعی مشتری نیستند. وجود زیرساخت subscription/credits نیز جایگزین مدل مستقل Service SKU، entitlement و usage ledger موردنیاز Product Specification نیست.

### ۴.۶ Offer، PIP و چرخه بهبود

در schema index فعلی، جدول‌هایی برای مفاهیمی مانند organizations، brands، websites، competitors، recommendations، graph entities، crawl jobs و monitoring وجود دارند؛ اما declarationهای canonical برای Offer، نسخه‌های PIP، Growth Plan، Task و Outcome در schema بررسی‌شده مشاهده نشدند.

همچنین:
- صفحه product-review صرفاً OwnerDefinedPage با عنوان «بررسی محصول» را نمایش می‌دهد.
- صفحه planning نیز OwnerDefinedPage برای «برنامه اجرایی» است.
- وجود جدول recommendations یا competitor به‌تنهایی، چرخه Offer → Evidence → Assessment → Gap → Recommendation → Approved Plan → Task → Outcome را اثبات نمی‌کند.

**نتیجه:** هسته دامنه‌ای محصول MVP هنوز به‌صورت یک جریان end-to-end قابل اثبات نیست. این مهم‌ترین شکاف محصولی برای ادعای آمادگی MVP است.

## ۵. وضعیت CI و تست‌ها

در وضعیت‌های commit بررسی‌شده:
- چهار status context از Vercel در حالت failure دیده شدند که همگی به مقصدی با پیام build-rate-limit / upgradeToPro اشاره می‌کنند.
- DeepSource: Secrets در حالت success بود.
- خروجی GitHub Actions در endpoint مربوط به workflowهای PR برای این commit، موردی برنگرداند؛ این endpoint همه انواع workflow را پوشش نمی‌دهد و نبود نتیجه را نباید به معنی نبود workflow تلقی کرد.

**تفسیر:** وضعیت‌های Vercel در دسترس، دلیل کافی برای نسبت دادن شکست به کد نیستند؛ مقصد نشان می‌دهد محدودیت build rate در سرویس وجود داشته است. با این حال build موفق نیز اثبات نشده است. تست‌ها در این بازبینی خوانده شدند اما اجرا نشدند؛ بنابراین نتیجه pass/fail جدیدی برای تست‌ها گزارش نمی‌شود.

## ۶. شکاف‌ها و ترتیب منطقی اقدام بعدی

این ترتیب، پیشنهاد فنی بر اساس وابستگی‌هاست و به معنی انجام تغییرات کد در این commit نیست.

### اولویت صفر — تثبیت شواهد و مرز عرضه
1. تهیه baseline اجرایی روی محیط کنترل‌شده با نسخه Node/pnpm و lockfile مشخص.
2. اجرای test، typecheck، lint و build و ثبت خروجی کامل.
3. اجرای integration/E2E با پایگاه داده disposable و آزمون tenant isolation.
4. بررسی واقعی providerها، credentialها، حالت‌های LIVE/MOCK/HYBRID و persistence.
5. ثبت وضعیت deploy و migration فقط با دسترسی مجاز به محیط مربوط.

### اولویت یک — صداقت داده و کنترل سرویس
1. قرارداد واحد برای وضعیت provider و نتیجه: LIVE، MOCK، HYBRID، PARTIAL، FAILED و UNKNOWN.
2. جلوگیری از بازگشت موفقیت‌آمیز خروجی شبیه‌سازی‌شده بدون برچسب صریح.
3. تفکیک نتایج تحلیل واقعی از fallback در Technical SEO و Competitive Analysis.
4. تعریف منبع حقیقت برای Service SKU، entitlement، quota و usage و حذف اتکای عملیاتی به plan/usage ثابت در marketplace.
5. حفظ احراز هویت سروری، مجوز tenant، محدودیت مصرف و رفتار fail-closed در تمام سرویس‌ها.

### اولویت دو — تکمیل هسته محصول
1. طراحی قرارداد دامنه Seller/Provider، Offer و OfferChannel با پشتیبانی از فرد و کسب‌وکار.
2. طراحی PIP نسخه‌دار و ارتباط آن با Offer.
3. تعریف Evidence و provenance با وضعیت‌های UNKNOWN، NOT_PROVIDED، NOT_VERIFIED، NOT_APPLICABLE و FAILED.
4. تعریف مدل و جریان Assessment، Gap و Recommendation متصل به evidence.
5. تعریف Growth Plan با تأیید نسخه مشخص، Task و Outcome؛ بدون اجرای خودکار اقدامات بیرونی.
6. طراحی migration و RLS فقط پس از تثبیت مدل و بررسی مصرف‌کنندگان و الگوهای tenant موجود.

### اولویت سه — پایلوت و آمادگی عرضه
1. انتخاب یک زیر‌بخش مشخص از کسب‌وکارهای دیجیتال ایران برای پایلوت؛ این انتخاب باید با کشف مشتری انجام شود.
2. تعریف سناریوی پایلوت با داده مجاز، معیار موفقیت و روش ثبت بازخورد.
3. اندازه‌گیری زمان و هزینه واقعی ارائه، کیفیت شواهد، خطا و تکرارپذیری.
4. تعیین قیمت و بسته‌بندی پس از مشاهده رفتار خرید و هزینه ارائه.
5. تهیه گزارش Release Readiness با شواهد runtime، امنیت، پایداری، داده و provider.

## ۷. تصمیم‌هایی که هنوز نباید از طرف تیم فنی حدس زده شوند

- شهر/خوشه جغرافیایی و زیر‌بخش نخست کسب‌وکارهای دیجیتال در ایران.
- ارز نمایش قیمت، روش تسویه و قواعد پرداخت.
- قیمت، بسته‌بندی، سهم سرویس خودخدمت و تحلیل همراه.
- سقف Offer و quota هر سرویس.
- حداقل evidence و منابع مجاز برای هر نوع ارزیابی.
- نقش‌ها و اختیار تأیید Growth Plan و مالکیت Task.
- محدوده پایلوت اولیه و معیار عبور به عرضه عمومی.

تصمیم‌های بازار و زبان که مالک صریحاً تعیین کرده است، در اسناد راهبردی ثبت شده‌اند: بازار اولیه ایران، کسب‌وکارهای دیجیتال به‌عنوان مشتری مرحله اول، آژانس‌ها در مرحله دوم و فارسی به‌عنوان زبان اصلی. این تصمیم‌ها نباید با فرضیه‌های قبلی درباره ورود آژانس‌ها یا توسعه هم‌زمان بین‌المللی جایگزین شوند.

## ۸. نتیجه قابل استفاده در معرفی سرمایه‌گذاری

بیان مجاز در این مرحله:
- دامنه و معماری هدف محصول در Product Specification تعریف شده است.
- مخزن دارای زیرساخت‌های موجود در حوزه احراز هویت، Workspace، خزش، SEO/AI intelligence، رقبا، billing و monitoring است.
- بخشی از این زیرساخت‌ها در سطح کد و تست repository قابل مشاهده‌اند.
- پیاده‌سازی کامل چرخه Offer/PIP تا Growth Plan و Outcome و آمادگی عملیاتی همه سرویس‌ها هنوز با شواهد end-to-end تأیید نشده‌اند.

بیان‌های غیرمجاز تا زمان ارائه مدرک:
- «MVP کامل و آماده عرضه عمومی است».
- «تمام تحلیل‌ها زنده و مبتنی بر داده واقعی‌اند».
- «همه خروجی‌های رقابتی و سئو از داده واقعی استخراج می‌شوند».
- «Entitlement و مصرف هر سرویس در marketplace به‌صورت پایدار و کامل اعمال می‌شود».
- هر ادعای مشتری، درآمد، traction، ROI یا رشد بدون مدرک مستقل.

## ۹. منابع و فایل‌های بررسی‌شده

- [Commit مبنای بررسی main](https://github.com/DiabloNova/oxenn/commit/58370ac8792a9b7e5d5ad2de9b3660c66334c757)
- [MVP Product Specification](../../product/OXENN_MVP_PRODUCT_SPECIFICATION.md)
- [Engineering Baseline موجود](../../project/MVP_ENGINEERING_BASELINE.md)
- [MVP Baseline و برنامه اجرایی](../../../MVP/roadmap_plan/MVP/MVP_baseline.md)
- [MVP Map](../../../MVP/architecture_map/MVP_map.md)
- [Product Map](../../../MVP/architecture_map/project_map.md)
- [Free Audit API](../../../src/app/api/v1/audit/free/route.ts)
- [Free Audit tests](../../../tests/unit/features/audit/free-audit.test.ts)
- [API authorization](../../../src/services/auth/authorization.ts)
- [Technical SEO API](../../../src/app/api/v1/optimization/technical/route.ts)
- [Competitive Analysis API](../../../src/app/api/v1/analysis/competitive/route.ts)
- [AI Visibility provider registry](../../../src/services/ai/ai-visibility-provider.ts)
- [Dashboard service catalog](../../../src/services/dashboard-services/index.ts)
- [Billing subscription service](../../../src/features/billing/services/subscription-service.ts)
- [Product Review page](../../../src/app/[locale]/dashboard/product-review/page.tsx)
- [Planning page](../../../src/app/[locale]/dashboard/planning/page.tsx)
- [Service Marketplace page](../../../src/app/[locale]/dashboard/services/page.tsx)
- [Schema index](../../../database/schema/index.ts)
- [Tenant auth boundary tests](../../../tests/unit/api/v1/tenant-auth-boundaries.test.ts)

## ۱۰. وضعیت تحویل

- نوع تغییر: مستندات ارزیابی؛ بدون تغییر کد محصول.
- schema یا migration: تغییر نکرد.
- dependency یا configuration: تغییر نکرد.
- deploy یا عملیات production: انجام نشد.
- تست/build محلی: اجرا نشد؛ محیط اجرا در این بازبینی در دسترس نبود.
- نتیجه: بازبینی ایستای repository تکمیل شد؛ Release Readiness هنوز تأیید نشده است.


---

## ۱۱. بازبینی تکمیلی روی main جاری — ۳ دسامبر ۲۰۲۶

این الحاقیه، گزارش snapshot قبلی را به‌صورت محدود با main جاری تطبیق می‌دهد. مبنای بازبینی:
- main در زمان مقایسه: 15c1b74e662e074e5dbd8d9f744e1c3f81b6426e
- مقایسه از commit مبنای گزارش قبلی 58370ac8792a9b7e5d5ad2de9b3660c66334c757 تا main: ۱۳۶ commit جلوتر و ۸۴ فایل تغییرکرده.
- این بازبینی یک ممیزی کامل تمام ۸۴ فایل یا اجرای runtime نیست؛ فقط مسیرهای کلیدی مرتبط با آمادگی محصول و ادعاهای قبلی دوباره بررسی شدند.

### ۱۱.۱ اصلاح یافته Competitive Analysis

یافته بخش ۴.۳ این گزارش درباره fallback شبیه‌سازی‌شده و ذخیره‌سازی best-effort، با main جاری منطبق نیست و باید تاریخی تلقی شود.

در main جاری، فایل src/app/api/v1/analysis/competitive/route.ts:
- درخواست را با authorizeApiRequest احراز هویت می‌کند.
- برای نبود داده خزش/شواهد متصل، پاسخ unavailable با HTTP 503 می‌دهد.
- در این مسیر فعلی، گزارش مصنوعی جایگزین شواهد نشده و پیش از اتصال شواهد، گزارش persist نمی‌شود.
- تست tests/unit/api/v1/analysis/competitive.test.ts صراحتاً بررسی می‌کند که پیش از اتصال crawl evidence، گزارش جعل یا ذخیره نشود و خطاهای authorization حفظ شوند.

**نتیجه به‌روز:** این مسیر نسبت به رفتار fallback قبلی محافظه‌کارانه‌تر و fail-closed شده است؛ اما تا زمانی که pipeline شواهد خزش، اتصال به Brand/Project/Website، تولید یافته و persistence کامل و در محیط کنترل‌شده آزموده نشود، Competitive Analysis یک قابلیت آماده عرضه end-to-end محسوب نمی‌شود.

### ۱۱.۲ یافته‌های همچنان معتبر یا تأییدشده

- Free Audit: route جاری authorizeApiRequest را پیش از quota/crawl اجرا می‌کند. تست فعلی، رد anonymous و user-only session، idempotency، quota، محدودیت ورودی و خطاهای crawl را پوشش می‌دهد. این شواهد repository-level هستند، نه اثبات production.
- Technical SEO: route جاری احراز هویت دارد؛ اما در نبود کلید معتبر Firecrawl یا شکست scrape، مسیر mock/simulation فعال می‌شود. بنابراین خروجی همچنان ممکن است MOCK/HYBRID باشد و نباید بدون برچسب وضعیت به‌عنوان تحلیل زنده فروخته شود.
- AI Visibility: registry جاری در صورت انتخاب‌نشدن provider واقعی یا نبود پیکربندی لازم، MockAIVisibilityProvider را برمی‌گرداند. وجود کلاس Gemini در مخزن به‌تنهایی اتصال عملیاتی را اثبات نمی‌کند.
- Service Marketplace: در src/services/dashboard-services/index.ts، planهای workspace در Map درون‌حافظه‌ای نگهداری و چند شناسه workspace به‌صورت ثابت seed می‌شوند؛ usage نیز با اعداد ثابت تولید می‌شود. این نمایش، ledger مصرف واقعی یا entitlement authoritative نیست.
- Billing persistence: subscription-service به tenantSubscriptions و tenantQuotas متصل است؛ این زیرساخت به‌تنهایی یکپارچگی کامل Service SKU، entitlement، quota و marketplace را ثابت نمی‌کند.
- Product Review و Planning: صفحات جاری همچنان OwnerDefinedPage/placeholder هستند؛ چرخه کامل Offer → Assessment → Recommendation → Approved Plan → Task → Outcome از این صفحات قابل اثبات نیست.

### ۱۱.۳ وضعیت مدل دامنه در schema جاری

در database/schema/index.ts در main جاری، ۶۸ declaration از نوع pgTable مشاهده شد؛ از جمله brands، websites، competitors، recommendations، citations، citationSources، citationOccurrences، technicalAudits، competitiveAnalyses و crawlResults. فایل‌های schema ماژولار جداگانه نیز در پوشه schema وجود دارند.

در فایل‌ها و declarationهای بررسی‌شده، جدول canonical برای Offer، نسخه‌های PIP، Growth Plan، Task یا Outcome پیدا نشد. Brand Profile ساختاریافته و versioned در لایه feature و Server Actionهای مربوطه اضافه شده و شامل فیلدهای Offer، مخاطب، رقبا و evidence است؛ اما Brand Profile به‌تنهایی جایگزین موجودیت مستقل Offer و جریان versioned PIP مصوب محصول نیست.

این نتیجه صرفاً درباره schema و مسیرهای بررسی‌شده در main جاری است؛ پیش از طراحی مدل داده جدید باید کل مصرف‌کنندگان، schemaهای ماژولار و migrations دوباره جست‌وجو شوند.

### ۱۱.۴ ابزارهای قابل اجرای repository

package.json در main جاری موارد زیر را اعلام می‌کند:
- Node.js: نسخه ۲۲ یا بالاتر.
- pnpm: نسخه 10.30.3.
- test: Vitest.
- test:unit و test:db: پروژه‌های جداگانه Vitest.
- test:isolation: اجرای suite ایزولیشن.
- typecheck، lint و build.
- db:generate و db:migrate مبتنی بر Drizzle.

در این بازبینی فقط scriptها و sourceها خوانده شدند. هیچ dependency نصب نشد و هیچ test، typecheck، lint، build، migration یا اتصال دیتابیس اجرا نشد. بنابراین نتیجه pass/fail جدید وجود ندارد.

### ۱۱.۵ اولویت اصلاح‌شده برای آمادگی محصول

1. **P0 — صحت خروجی:** وضعیت LIVE/MOCK/HYBRID/PARTIAL/FAILED/UNKNOWN باید در response، ذخیره‌سازی و UI سازگار و قابل مشاهده باشد؛ fallback شبیه‌سازی نباید موفقیت واقعی جا زده شود.
2. **P0 — Competitive evidence pipeline:** اتصال crawl evidence به Brand/Project/Website و ذخیره‌سازی transactional/قابل ردیابی؛ تا آن زمان پاسخ 503 صحیح‌تر از گزارش ساختگی است.
3. **P0 — Technical SEO:** جداسازی مسیر mock از مسیر production، حذف امتیاز ثابت از خروجی زنده و اتصال هر finding به اندازه‌گیری قابل ردیابی.
4. **P1 — AI Visibility:** provider انتخاب‌شده، مدل/نسخه، prompt، locale، timestamp و پاسخ خام/شواهد در هر observation ثبت شوند؛ default mock فقط در تست/محیط توسعه فعال باشد یا برچسب صریح داشته باشد.
5. **P1 — Service Catalog و entitlement:** منبع حقیقت persistent برای SKU، entitlement، quota و usage تعریف شود؛ داده seed/Map فقط fixture تست بماند.
6. **P1 — هسته دامنه:** مدل Offer و PIP versioned و ارتباط آن با evidence/assessment تعریف شود؛ Brand Profile موجود به‌عنوان منبع/ورودی بررسی شود، نه اینکه بدون تحلیل به Offer تغییرنام یابد.
7. **P2 — برنامه بهبود:** Growth Plan، approval version، Task و Outcome با تاریخچه تغییر و مالکیت تعریف شوند.
8. **P2 — release verification:** اجرای test/unit، test/db، isolation، typecheck، lint و build روی محیط کنترل‌شده با Node/pnpm ثبت‌شده و سپس آزمون provider/runtime با credential مجاز.

### ۱۱.۶ نتیجه قابل استفاده در اسناد سرمایه‌گذار

بیان مجاز به‌روز:
- مخزن شامل زیرساخت و قابلیت‌های قابل مشاهده در حوزه Workspace/Auth، Brand Profile، خزش، SEO/AI visibility، citation/competitor intelligence و billing است.
- مسیر Competitive Analysis اکنون در نبود شواهد متصل، به‌جای تولید گزارش ساختگی fail-closed می‌کند.
- برخی مسیرهای SEO و AI Visibility هنوز fallback/mock دارند.
- مدل canonical Offer/PIP و چرخه کامل برنامه/وظیفه/نتیجه در schema بررسی‌شده اثبات نشده است.
- تست و build در این بازبینی اجرا نشده و Release Readiness runtime/production تأیید نشده است.

بیان «MVP کامل»، «همه تحلیل‌ها live»، «Competitive Analysis آماده عرضه»، «همه entitlementها authoritative» یا «آمادگی انتشار عمومی» همچنان مجاز نیست.

**وضعیت این الحاقیه:** بازبینی ایستای محدود روی main جاری؛ بدون تغییر کد، schema، migration، dependency، deploy یا اجرای تست.
