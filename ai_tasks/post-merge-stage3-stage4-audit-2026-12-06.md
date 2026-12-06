# OXENN — ممیزی پس از ادغام Stage 3 و Stage 4

**تاریخ ممیزی:** 2026-12-06  
**مخزن:** `DiabloNova/oxenn`  
**شاخه ممیزی:** `audit/post-merge-stage3-stage4-2026-12-06`  
**مبنای ممیزی:** `main@c294863761fd5d1c49e3783728f88df2a9a24f3b`  
**Stele:** `TASK-106` (Stage 3)، `TASK-108` (Stage 4)، `DOC-99`، `DOC-138`، `DOC-140`  
**نوع کار:** فقط‌خواندنی روی مخزن اصلی؛ این گزارش تنها تغییر ثبت‌شده روی شاخه ممیزی است.

---

## 1. خلاصه اجرایی

**Stage 3 پذیرفته نشده است و Stage 4 نیز کامل نیست.** چند لایه مهم از Stage 3 روی `main` پیاده‌سازی شده و تست‌های CI آن‌ها موفق‌اند؛ اما الزام‌های تغییرناپذیری Website، Restore، سازگاری lifecycle محصول، و شواهد پذیرش migration هنوز کامل نیستند. Stage 4 نیز بخشی از UI و زیرساخت crawl را دارد، ولی جریان واقعی اتصال Website، crawl-to-evidence، کشف رقبا، تحلیل رقابتی، مدل تجاری/پرداخت و پذیرش E2E به یک زنجیره انتها‌به‌انتها متصل نشده‌اند.

نتیجه بر اساس شواهد فعلی:

| حوزه | نتیجه ممیزی |
|---|---|
| محدودیت حداکثر یک Website برای هر Workspace | **پیاده‌سازی شده؛ آزمون رفتاری موجود موفق** |
| Page/Monitoring هم‌مالک با Website | **Composite FK پیاده‌سازی شده؛ آزمون منفی موجود موفق** |
| شکست migration در حضور داده ناسازگار قدیمی، تحت هویت واقعی migrator و FORCE RLS | **اثبات نشده** |
| اتصال Website به Workspace مطابق lifecycle مصوب | **ناسازگاری کد و تصمیم محصول** |
| تغییرناپذیری `domain` و `normalized_url` در PostgreSQL | **پیاده‌سازی نشده** |
| Restore همان Website soft-deleted | **پیاده‌سازی نشده** |
| Brand↔Website association در سطح DB | **محدود به association کاربردی؛ FK مستقیم وجود ندارد** |
| Guided onboarding UI | **بخش اولیه پیاده‌سازی شده** |
| ذخیره پیش‌نویس چنددستگاهی/سمت سرور | **پیاده‌سازی نشده؛ localStorage مرورگر استفاده می‌شود** |
| Crawl امن و job orchestration | **زیرساخت مستقل موجود؛ اتصال به onboarding و evidence ناقص** |
| Competitor discovery و Competitive Analysis واقعی | **ناقص؛ endpoint تحلیل رقابتی عمداً 503 می‌دهد** |
| Brand intelligence مبتنی بر استخراج و شواهد نسخه‌دار | **ناقص؛ پروفایل و provenance اولیه موجود است** |
| کاتالوگ مستقل SEO/AEO/GEO، پیشنهاد پلن و پرداخت | **ناقص** |
| End-to-End acceptance کل جریان | **شواهد/اجرای E2E پیدا نشد** |

## 2. شاخه و مبنای Git

شاخه `audit/post-merge-stage3-stage4-2026-12-06` از `main` ساخته شد.

مقایسه بلافاصله بعد از ساخت:
- مبنای main: `c294863761fd5d1c49e3783728f88df2a9a24f3b`
- فاصله شاخه از main: صفر commit جلوتر و صفر commit عقب‌تر
- فایل‌های متفاوت در زمان ایجاد: صفر

شاخه از وضعیت فعلی main ساخته شده است، نه از snapshotهای قدیمی ثبت‌شده در TASK-106/TASK-108. هیچ تغییری روی `main`، PRهای ادغام‌شده، دیتابیس عملیاتی، Neon یا Production انجام نشد.

## 3. تطبیق وضعیت PRها با main

وضعیت بسته‌شدن PR با ادغام‌شدن یکی نیست. بررسی GitHub نشان داد تمام PRهای مرتبط زیر در وضعیت closed هستند، اما تعدادی از آن‌ها **بدون merge بسته شده‌اند**:

**PRهای مرتبط که merge شده‌اند:**
- #175 — Guided first-run Brand onboarding
- #176 — Brand Profile
- #179 — جلوگیری از گزارش‌های مصنوعی در Technical SEO/Competitive Analysis
- #186 — اصلاح lifecycle و قرارداد Workspace–Website
- #191 — محدودیت یکتای Website و Composite ownership FKها
- #193 — اصلاح یافته‌های review مربوط به #191 و citation/savepoint

**PRهای مرتبط که closed ولی unmerged هستند:**
- #174 — Stage 3 Workspace/Website enforcement؛ تغییرات این PR نباید به‌عنوان تغییرات merge‌شده فرض شوند. بخشی از نیازهای schema بعداً در مسیر #191 پیاده‌سازی شده‌اند.
- #177 — اصلاح Brand intelligence/mock provisioning؛ تغییرات PR به‌صورت مستقل merge نشده‌اند. #179 فقط بخشی از مسئله synthetic analysis را با fail-closed کردن endpoint پوشش می‌دهد.
- #190 — مستندات Restore و guard تغییرناپذیری؛ در توضیح بستن PR اعلام شده که تغییرات مستنداتی آن به #186 منتقل شده است. نسخه فعلی مستندات این الزامات را منعکس می‌کند، اما کد و migration هنوز آن‌ها را اجرا نمی‌کنند.
- #192 — single-Brand-per-Workspace و اصلاحات citation؛ merge نشده است. بنابراین unique constraint تک-Brand پیشنهادی آن، بخشی از قرارداد اجرایی main محسوب نمی‌شود.

PRهای بسته‌شده غیرمرتبط نیز در مخزن وجود دارند؛ بنابراین عبارت «همه PRها merge شدند» در GitHub دقیق نیست. وضعیت صحیح این است که PRهای باز فعلی تعیین تکلیف/بسته شده‌اند، اما برخی بسته‌شدن‌ها unmerged بوده‌اند.

## 4. وضعیت CI و checkها روی main

آخرین GitHub Actions run مربوط به commit مبنا:
- Run ID: `47629448612`
- Run number: `1626`
- نتیجه: **success**

چهار job موفق:
1. **Unit Tests:** تست‌های unit، UI و DB guard tests موفق.
2. **Build and Test:** dependency audit، typecheck، lint، tenant-table alignment، RLS migration coverage، مستندات، Drizzle migration chain، build و generated-file no-drift موفق.
3. **Isolation Suite:** اجرای تست PostgreSQL روی سرویس disposable متعلق به همان job موفق.
4. **Publish coverage to Qlty:** موفق.

وضعیت checkهای خارج از GitHub Actions یکسان نبود:
- `Vercel – oxenn`: موفق
- سه context دیگر Vercel با نام‌های `oxenn-5987`، `oxenn-q9bo` و `oxenn-7338`: failure
- DeepSource Secrets: موفق

علت دقیق سه failure فعلی Vercel از داده status بررسی‌شده قابل اثبات نبود؛ آن‌ها را نه به‌عنوان build failure قطعی و نه به‌عنوان rate-limit قطعی طبقه‌بندی نمی‌کنم. وضعیت deployment/Production از این ممیزی استنتاج نشده است.

## 5. ممیزی Stage 3 — Domain، Database و Tenant Isolation

### 5.1 مواردی که واقعاً در main وجود دارند

در `database/schema/index.ts` و migration `0020_majestic_stark_industries.sql` موارد زیر وجود دارد:
- unique index غیرمشروط `idx_websites_organization` روی `websites(organization_id)`؛ بنابراین Website فعال و soft-deleted هر دو slot واحد Workspace را مصرف می‌کنند.
- کلید مرجع یکتای `websites(id, organization_id)`.
- Composite FK برای `pages(website_id, organization_id)` به `websites(id, organization_id)`.
- Composite FK مشابه برای `monitoring_configs`.

تست `tests/isolation/workspace-website-integrity.ts` در Isolation Suite:
- درج Website دوم در Workspace دارای Website soft-deleted را با SQLSTATE `23505` رد می‌کند.
- درج Page و Monitoring در Workspace دیگر را با `23503` رد می‌کند.
- تغییر تنها `organization_id` در Page/Monitoring را در حالی که Website متعلق به Workspace قبلی است رد می‌کند.
- برای Workspace دیگر ایجاد Website مستقل را مجاز می‌کند.

این تست با CI موفق فعلی، شواهد خوبی از **رفتار constraintهای موجود پس از اعمال migration** است. این شواهد را به معنی اجرای migration روی دیتابیس عملیاتی یا آزمون مسیر migration در حضور داده قدیمی ناسازگار تعبیر نمی‌کنم.

### 5.2 محدودیت preflight migration 0020

Migration 0020 پیش از DDL چند query فقط‌خواندنی برای تشخیص duplicate Website و cross-Workspace reference دارد. با توجه به FORCE RLS در migration 0005 و اینکه migrator context tenant ایجاد نمی‌کند، این queryها تحت نقش migrator فاقد BYPASSRLS نمی‌توانند visibility کامل همه Workspaceها را تضمین کنند. بنابراین خروجی clean این preflightها، proof سراسری نیست.

خود DDL همچنان fail-closed است: unique-index build و Composite FK creation/validation ناسازگاری را رد می‌کنند. اما معیار Stage 3 علاوه بر وجود constraint، اجرای سناریوی داده ناسازگار از پیش موجود و مشاهده شکست DDL تحت همان هویت migrator و FORCE RLS را مطالبه می‌کند. چنین rehearsal مستقلی در شواهد فعلی پیدا نشد. تست موجود ابتدا migration chain را روی DB disposable تازه اجرا می‌کند و بعد constraintها را می‌آزماید؛ این با تست شکست migration روی دیتابیس از پیش seed‌شده یکی نیست.

**اقدام درست:** migration تاریخی 0020 را صرفاً برای اصلاح متن preflight دستکاری یا constraintهای موجود را دوباره تولید نکنیم. برای Gate باقیمانده باید harness مجزا، fixtureهای از پیش ناسازگار و آزمون migration failure در PostgreSQL disposable طراحی شود.

### 5.3 تغییرناپذیری Website ناقص است — یافته با اولویت بالا

در `WebsiteRepository.save`:
- upsert فقط وقتی روی Website موجود اعمال می‌شود که `websites.domain = EXCLUDED.domain` باشد؛ پس تغییر domain از این مسیر repository به‌درستی پذیرفته نمی‌شود.
- با این حال همان upsert مقدار `normalized_url` را از `EXCLUDED.normalized_url` به‌روزرسانی می‌کند؛ بنابراین مقدار normalized URL بعد از ایجاد ثابت نمی‌ماند.
- در migrationهای 0020 تا 0022 و schema جاری، trigger/constraint دیتابیسی برای رد direct SQL update روی `domain` و `normalized_url` مشاهده نشد.

در نتیجه invariant موردنیاز هم در repository برای `normalized_url` و هم در PostgreSQL برای هر دو ستون کامل نیست. افزودن guard دیتابیسی باید با migration تولیدشده توسط Drizzle، همراه با تست direct SQL در DB disposable انجام شود؛ schema snapshot/journal نباید دستی نوشته شوند.

### 5.4 Restore هنوز وجود ندارد

در `IWebsiteRepository` فقط `findById`، `findByDomain`، `findByOrganizationId`، `save` و `deleteSoft` دیده می‌شود؛ متد Restore وجود ندارد. `WebsiteRepository.deleteSoft` هم row را soft-delete می‌کند، اما مسیر tenant-scoped برای revive همان row مشاهده نشد.

طبق قرارداد جاری، تا زمانی که Restore با حفظ همان `id`، `organization_id`، `domain` و `normalized_url` پیاده‌سازی نشده است، حذف Website از مسیر کاربر نباید عرضه شود. این موضوع باید با جست‌وجوی کامل همه callers و سطح UI/API پیش از هر تغییر کنترل شود.

### 5.5 lifecycle ثبت‌نام و اتصال Website با تصمیم محصول ناسازگار است

تصمیم مصوب اصلاح‌شده برای جریان محصول:
- Workspace در زمان ثبت‌نام ایجاد می‌شود و معتبر است که هنوز Website نداشته باشد.
- پس از تکمیل ثبت‌نام/تأیید ایمیل/ورود به داشبورد، کاربر در «My Brand» اولین Website را به همان Workspace متصل می‌کند.
- Website و setup اولیه‌اش در تراکنش واحد ایجاد می‌شوند؛ شکست آن نباید Workspace موجود را حذف کند.

اما کد فعلی:
- `registerAction` در `src/app/actions/auth.ts` فقط User، Profile و Credential ایجاد می‌کند و صریحاً می‌گوید Workspace/Website بعداً provision می‌شوند.
- `completeBrandOnboardingAction` در `src/app/actions/brand-onboarding.ts` برای مسیر جدید، Organization، Website، Brand، Membership و اتصال session را در یک تراکنش ایجاد می‌کند.
- اگر کاربر از قبل عضو Workspace باشد، همین action مسیر `existing_workspace` را برمی‌گرداند و Website/Brand را ایجاد نمی‌کند.
- UI در `GuidedBrandOnboarding.tsx` در این وضعیت اعلام می‌کند اطلاعات فرم روی Workspace اعمال نشده؛ کاربر می‌تواند draft را دانلود کند و آن را کنار بگذارد.
- `BrandProfileForm` در صورت نبود Website وضعیت `website-missing` را نمایش می‌دهد و خود آن نیز عملیات ایجاد اولین Website را انجام نمی‌دهد.

بنابراین پیاده‌سازی فعلی با lifecycle مصوب «Workspace از زمان signup، اتصال Website بعداً در My Brand» یکسان نیست. این **مانع P1 جریان onboarding** است و باید پیش از توسعه crawl/competitor روی آن تصمیم و اصلاح محدود انجام شود. اصلاح نباید به ساخت Workspace دوم یا انتقال Workspace کاربر دعوت‌شده منجر شود.

### 5.6 Brand↔Website و Page ownership

- Schema برای Brand و Website هر دو `organization_id` دارد، اما FK مستقیم Brand→Website ندارد.
- Onboarding شناسه Website و URL را داخل `brands.properties` می‌نویسد و Brand Profile با domain تطبیق می‌دهد؛ این association در سطح application است، نه FK.
- Composite FKهای Page/Monitoring رابطه مالکیت فعلی را enforce می‌کنند، اما به‌تنهایی اثبات نمی‌کنند که هر مسیر مجاز، Page ownership را immutable نگه می‌دارد. تست فعلی mismatch را رد می‌کند، نه تمام تلاش‌های انتقال هم‌زمان هر دو ستون.
- inventory کامل تمام writerها، workerها، cacheها، evidence و downstream data در Stage 3 closeout plan همچنان معیار پذیرش است.

**نتیجه Stage 3:** constraintهای اصلی cardinality و composite ownership در main وجود دارند و یک بخش از رفتارشان با PostgreSQL disposable در CI تأیید شده است؛ اما lifecycle، immutability، Restore، migration failure rehearsal، Brand association و برخی گیت‌های repository/runtime هنوز بسته نشده‌اند. TASK-106 نباید complete شود.

## 6. ممیزی Stage 4 — Onboarding، Crawl، Competitors، Brand و Subscription

### 6.1 Guided Brand Onboarding

موارد موجود:
- UI چهارمرحله‌ای در `GuidedBrandOnboarding.tsx`.
- اعتبارسنجی URL عمومی HTTP(S).
- ثبت اولیه Workspace/Website/Brand در تراکنش واحد برای حالت ساخت جدید.
- تست‌های unit برای atomic writes، rollback، validation، session/idempotency.
- مسیر Agency فعلاً fail-closed می‌شود و به کاربر می‌گوید مدل چندمشتری آژانس هنوز فعال نیست. با توجه به deferred بودن مدل agency، این رفتار درست‌تر از ایجاد Workspace ناقص است.

محدودیت‌ها:
- draft با `localStorage` مختص user و TTL هفت‌روزه ذخیره می‌شود؛ ذخیره سمت سرور و resume چنددستگاهی نیست.
- مهم‌تر، flow ساخت Workspace/Website در action با lifecycle مصوب که Workspace را در signup ایجاد می‌کند و بعداً Website را متصل می‌کند هماهنگ نیست (جزئیات در §5.5).

### 6.2 Website crawl و امنیت

زیرساخت مستقل crawl واقعاً در repository وجود دارد:
- `POST /api/v1/crawl` احراز هویت و Workspace را از session resolve می‌کند و job را در tenant context ثبت می‌کند.
- `CrawlOrchestrator`، job/result/cache repository و worker در مسیر مجزا وجود دارند.
- Router در صورت وجود `FIRECRAWL_API_KEY` ابتدا Firecrawl را اضافه می‌کند و internal HTTP provider نیز در دسترس است.
- SSRF host validation، DNS checks، safe fetch، redirect policy، byte budget و testهای مرتبط در source موجودند.
- Isolation/Unit CI فعلی سبز است.

اما اتصال محصولی ناقص است:
- `completeBrandOnboardingAction` پس از ساخت پروفایل crawl را trigger نمی‌کند.
- Crawl result به یک pipeline کامل برای ایجاد/به‌روزرسانی Page و تولید evidence قابل‌تأیید Brand متصل نشده است.
- وجود worker در source، اثبات اجرای آن در محیط عملیاتی یا وجود credential واقعی Firecrawl نیست.

### 6.3 Competitor Discovery و Competitive Analysis

- `CompetitorDiscoveryService` وجود دارد و domain candidate را با signal و confidence ارزیابی می‌کند؛ مسیر صریح کاربر برای ثبت competitor نیز در service در نظر گرفته شده است.
- این service به‌تنهایی crawl-based بازار و پیشنهاد رقبا را ثابت نمی‌کند.
- endpoint `/api/v1/analysis/competitive` در main عمداً `503 REAL_CRAWL_EVIDENCE_REQUIRED` برمی‌گرداند و صریحاً از تولید یا ذخیره score/finding مصنوعی جلوگیری می‌کند.

این fail-closed behavior صحیح است، اما قابلیت Competitive Analysis برای استفاده واقعی هنوز فعال نیست. PR #179 مشکل synthetic output را محدود کرده؛ آن را معادل تکمیل pipeline رقابتی تلقی نمی‌کنیم.

### 6.4 Brand Intelligence و provenance

- صفحه My Brand و ذخیره Brand Profile وجود دارند.
- metadata برای تفکیک user-provided، website-extracted، inferred و legacy-unknown/confirmation قابل ثبت است.
- پروفایل و وضعیت review قابل خواندن/ذخیره هستند.

اما در جریان onboarding فعلی، اطلاعات ورودی عمدتاً از کاربر دریافت می‌شود. اتصال crawl → extracted facts → inferred facts → evidence/provenance → user confirmation به شکل کامل و نسخه‌دار اثبات نشده است. وجود type و provenance helper به‌تنهایی این زنجیره را کامل نمی‌کند.

### 6.5 Subscription، Catalog و Payment

- `SubscriptionService` وضعیت اشتراک tenant را از DB می‌خواند، نبود اشتراک را به Free plan برمی‌گرداند و entitlement/quota را بررسی می‌کند.
- `PLANS` در حال حاضر Free/Professional/Business/Enterprise است و quotaهای عمومی دارد.
- در همین تعریف هنوز `maxProjects` وجود دارد؛ این فیلد با تصمیم محصول مبنی بر نبود Project در domain model سازگار نیست و باید به‌صورت یک schema/contract debt بررسی شود، نه اینکه فوراً با جایگزینی اسمی حذف شود.
- در tree بررسی‌شده action/API مشخصی برای checkout/payment provider یا خرید مستقل SKUهای SEO/AEO/GEO پیدا نشد.
- پیشنهاد اشتراک توضیح‌پذیر، کاتالوگ مستقل خدمات، قیمت و ارز مصوب، و تأیید پرداخت سمت سرور/فعال‌سازی idempotent entitlement هنوز قابل اثبات نیستند.

هیچ payment provider، checkout، live entitlement activation یا deployment در این ممیزی اجرا یا آزمایش نشده است.

### 6.6 E2E و پذیرش محصول

در GitHub Actions آخرین main jobهای Unit، UI، DB guard و Isolation وجود دارند و موفق شده‌اند؛ اما workflow و tree بررسی‌شده یک E2E suite که از signup تا اتصال Website، crawl، competitor confirmation، Brand intelligence، subscription و entitlement را با fa/en و RTL/LTR طی کند نشان ندادند. آزمون‌های component/action جایگزین این پذیرش یکپارچه نیستند.

**نتیجه Stage 4:** Stage 4 یک vertical slice اولیه برای onboarding و یک crawl subsystem مستقل دارد، ولی زنجیره‌های evidence و competitor و commercial و E2E ناقص‌اند. TASK-108 باید باز بماند.

## 7. ترتیب منطقی ادامه کار

برای جلوگیری از regression یا migration تکراری، ادامه باید با این ترتیب انجام شود:

1. **تثبیت lifecycle مصوب در کد:** Workspace در signup ایجاد شود؛ onboarding/My Brand به‌جای ساخت Workspace دوم، Website اول را به همان Workspace متصل کند. Invitation/عضویت در Workspace موجود باید مسیر جداگانه و امن داشته باشد.
2. **تکمیل Gate B بدون تکرار schema:** guard دیتابیسی برای immutable بودن `domain` و `normalized_url` و قرارداد repository/API؛ Restore tenant-scoped همان Website؛ تا آن زمان soft-delete کاربرمحور Website مسدود بماند.
3. **آزمون PostgreSQL کامل migration:** تست مثبت/منفی مستقل با داده قدیمی seedشده و نقش migrator پشتیبانی‌شده تحت FORCE RLS؛ همچنین تست direct SQL برای immutability، Restore، مالکیت Page و valid zero-Website Workspace. مهاجرت جدید فقط پس از بازبینی journal/snapshot و با Drizzle تولید شود.
4. **تکمیل Brand/Website و tenant data inventory:** قرارداد association و همه repository/API/worker/cache/evidence writers به‌صورت مستند و تست‌شده.
5. **Stage 4 crawl integration:** اتصال My Brand به crawl job، persistence نتیجه، ساخت/به‌روزرسانی Page و evidence با provenance، idempotency و retry؛ بدون ارسال داده به provider تأییدنشده.
6. **Competitor discovery واقعی:** استخراج signal از crawl/evidence، پیشنهادهای قابل‌ردیابی، امکان ورود دستی و تأیید کاربر؛ سپس فعال‌سازی endpoint Competitive Analysis فقط با داده واقعی.
7. **Brand Intelligence نسخه‌دار:** fact-level provenance/confidence/evidence و تأیید کاربر؛ داده inferred/extracted هرگز به‌صورت fact تأییدشده نمایش داده نشود.
8. **Commercial model:** حذف مفهومی Project از plan/quota contract، تعریف SKUهای مستقل SEO/AEO/GEO، قیمت/ارز/renewal/refund/overage و entitlementهای قابل‌ممیزی با تأیید مالک.
9. **Payment و E2E:** provider مجاز و server-side verification/idempotency پس از تصمیم تجاری؛ E2E مثبت/منفی فارسی/انگلیسی، RTL/LTR، tenant isolation، failure/retry و accessibility.
10. **پذیرش رسمی:** فقط پس از ارائه run/check/test evidence و بازبینی owner، TASK-106 بسته شود؛ سپس Stage 4 طبق معیارهای DOC-138 پذیرفته و TASK-108 بسته شود.

## 8. محدوده و محدودیت شواهد

- این ممیزی روی GitHub main و فایل‌های repository انجام شد؛ تست‌ها در این جلسه اجرا نشدند. نتیجه CI ثبت‌شده برای commit مبنا بررسی شد.
- این ممیزی به Neon یا هر دیتابیس عملیاتی متصل نشد؛ وضعیت اجرای migrations روی operational DB نامعلوم است.
- وضعیت credentials و configuration واقعی Firecrawl، crawl-worker runtime، payment provider، production deployment و live entitlement verification اثبات نشده است.
- هیچ داده‌ای در DB تغییر نکرد؛ migration، seed، backfill، payment، deployment و Production operation اجرا نشد.
- این گزارش پذیرش Stage 3/4 نیست؛ evidence register برای ادامه کار است.

## 9. منابع و شواهد اصلی

- main baseline: https://github.com/DiabloNova/oxenn/commit/c294863761fd5d1c49e3783728f88df2a9a24f3b
- latest GitHub Actions run: https://github.com/DiabloNova/oxenn/actions/runs/47629448612
- Workspace schema: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/database/schema/index.ts
- Website migration: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/database/drizzle/0020_majestic_stark_industries.sql
- PostgreSQL Website integrity suite: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/tests/isolation/workspace-website-integrity.ts
- Stage 3 closeout plan: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/docs/tasks_reports/database/task-106-stage-3-closeout-plan.md
- Workspace lifecycle contract: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/docs/architecture/features/WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md
- Registration: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/src/app/actions/auth.ts
- Guided onboarding: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/src/components/features/dashboard/GuidedBrandOnboarding.tsx
- Onboarding action: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/src/app/actions/brand-onboarding.ts
- Website repository: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/src/features/ai-intelligence/repositories/index.ts
- Competitive Analysis fail-closed endpoint: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/src/app/api/v1/analysis/competitive/route.ts
- Crawl API: https://github.com/DiabloNova/oxenn/blob/c294863761fd5d1c49e3783728f88df2a9a24f3b/src/app/api/v1/crawl/route.ts
- PR #191 (merged): https://github.com/DiabloNova/oxenn/pull/191
- PR #193 (merged): https://github.com/DiabloNova/oxenn/pull/193
- PR #174 (closed unmerged): https://github.com/DiabloNova/oxenn/pull/174
- PR #177 (closed unmerged): https://github.com/DiabloNova/oxenn/pull/177
- PR #190 (closed unmerged; superseded documentation): https://github.com/DiabloNova/oxenn/pull/190
- PR #192 (closed unmerged): https://github.com/DiabloNova/oxenn/pull/192
