# VoxelCraft | نسخهٔ آزمایشی 0.2.0 برای تست محلی

## اجرا از روی سورس گیت‌هاب

روی سیستم [Node.js 24](https://nodejs.org/) نصب کن. در پوشهٔ پروژه ابتدا وابستگی‌ها را با دستور اول نصب کن. دستور دوم بازی را اجرا می‌کند. در ویندوز پس از نصب وابستگی‌ها می‌توانی هر بار با **START-WINDOWS.cmd** بازی را باز کنی.

```sh
npm ci
npm run local
```

برای توقف بازی در پنجرهٔ سرور حرف Q را وارد کن و Enter بزن. برای اجرای تست‌ها از `npm test` استفاده کن. اجرای محلی بعد از نصب وابستگی‌ها به اینترنت یا حساب Turso نیاز ندارد.

بازی در [صفحهٔ محلی](http://127.0.0.1:3137) و مدیریت در [پنل محلی](http://127.0.0.1:3137/admin) است. فایل start-local.js کلیدهای مدیریت و نشست را در شروع اول می‌سازد، تنظیمات اتصال Turso را نادیده می‌گیرد و فقط روی همین کامپیوتر گوش می‌دهد. کپی آنلاین و حساب‌های قبلی همراه بسته نیستند. پس از تغییر client/index.html دوباره بازی را اجرا کن تا public/index.html ساخته شود.

## چند آزمایش پیشنهادی

۱. با نام تازه وارد شو و زمین رایگان بگیر. با دو حساب جدا در پنجرهٔ معمولی و خصوصی می‌توانی مالکیت، فروش و بازیکن دوم را بررسی کنی.

۲. یک مسیر را راه برو، چند بلوک بساز و یک بار صفحه را تازه کن. مختصات امن، تغییرات زمین و کیف پول را بررسی کن. در صورت مسدود بودن محل قبلی، بازیکن به محل شروع امن برمی‌گردد.

۳. برای بررسی اتصال ناپایدار از حالت Low data استفاده کن. این تنظیم مصرف شبکه را کاهش می‌دهد. برای ایجاد تأخیر واقعی باید اتصال را جداگانه محدود کنی. با قطع کامل ارتباط، حرکت متوقف می‌شود و بازی برای برگشت تلاش می‌کند. برای ثبت قطعی تراکنش و مالکیت، تأیید سرور لازم است.

۴. از بخش مدیریت با کلید data/admin-key.txt یک نسخهٔ کامل بگیر. برای آزمایش بازیابی، یک پوشهٔ جدا از ZIP باز کن، سرور قبلی را ببند و نمونهٔ تازه را اجرا کن. همهٔ تب‌های بازی را ببند و در پنل از RESTORE EVERYTHING استفاده کن. این کار دادهٔ محلی را جایگزین می‌کند. پیش از جایگزینی یک کپی بازیابی محلی ساخته می‌شود. فایل پشتیبان را خصوصی نگه دار.

## تغییرات برای تست

- پردازش زمین و ساخت هندسه در Web Worker مرورگر انجام می‌شود. در صورت نبود پشتیبانی، مسیر اصلی فعال می‌ماند. حافظهٔ محلی مرورگر و فاصلهٔ دید تطبیقی فشار پردازش را کم می‌کنند.
- پیام‌های موقعیت شماره دارند. سرور زمان سپری‌شده و مسیر برخورد را بررسی می‌کند. کلاینت برای اصلاح‌های کوچک و حرکت دیگران از هموارسازی استفاده می‌کند. اتصال دوباره با نشست قبلی و آخرین جای امن انجام می‌شود.
- فقط تغییرات زمین اطراف بازیکن به کلاینت تازه می‌رسد. وضعیت بازیکنان به شکل فشرده با ارسال تغییرات و بازسازی دوره‌ای فهرست فرستاده می‌شود. کلاینت قدیمی قالب قبلی را دریافت می‌کند.
- اصلاح ورود، باز شدن منو، کلیدهای میان‌بر، وضعیت اتصال، انتخاب زمین، پیش‌نمایش، قیمت نهایی و جلوگیری از تکرار درخواست‌ها انجام شده است. تغییرات بلوک ابتدا در مرورگر پیش‌نمایش می‌شوند و سرور می‌تواند آن‌ها را رد کند.
- پیشنهاد اجارهٔ مالک قبلی پس از فروش معتبر نیست. مدت پرداخت‌شده تا پایان دوره در دسترس است. تخریب مغازهٔ واجد شرایط درآمدش را متوقف می‌کند. باز بودن در، تشخیص ساختمان را به هم نمی‌زند.
- دو تصمیم طراحی قابل تغییر است. سهم همکار به درآمد و مجوزها مربوط است و هنگام فروش تمام می‌شود. در بازخرید NPC زمین رایگان ارزش نقدی ندارد. فرمول از ۸۰ درصد مجموع بهای ثبت‌شدهٔ زمین تا سقف ارزش رسمی، چهار سکه به ازای هر بلوک تا ۵۱۲ بلوک و امتیاز امکانات استفاده می‌کند. مصالح گران به تنهایی مبلغ بازخرید را بالا نمی‌برند.

## داده و مهاجرت

فایل data/voxelcraft.sqlite منبع اصلی داده است. حساب، پروفایل، دفتر تراکنش، درخواست‌های ثبت‌شده، موقعیت، مالکیت، بازار، اجاره و قطعات ۱۶ در ۱۶ جهان در SQLite قرار دارند. مختصات هنگام قطع عادی اتصال و در فواصل پنج ثانیه‌ای ذخیره می‌شوند. در قطع برق ممکن است چند ثانیه از حرکت اخیر ثبت نشده باشد. به فایل‌های JSON کوچک ساخته‌شده کنار دیتابیس به عنوان نسخهٔ پشتیبان تکیه نکن.

برای مهاجرت امن، ابتدا از نسخهٔ قبلی پشتیبان کامل بگیر و فقط روی کپی جداگانه تست کن. مسیر ورود اولیه از JSON قدیمی و بازیابی پشتیبان کامل نسخهٔ ۱ با دادهٔ ساختگی آزمایش شده است. سابقه‌ای که قبلاً از همهٔ کپی‌ها پاک شده باشد قابل بازسازی خودکار نیست. برای بازگشت به نسخهٔ قبلی از پشتیبان همان نسخه استفاده کن.

## برای توسعه‌دهنده

Based on mzml241/Minecraft-server at 42ec773b522890d15bec64f933574788623f03bf. Earlier notes in docs describe the original project. The launchers, local data model and checkpoint format documented here supersede those notes.

Use Node 24.24.0 for reproducible tests. The portable copy includes the unmodified Windows x64 Node executable and its license in runtime. Its SHA-256 is 48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e. The ws 8.21.3 license is in node_modules/ws. Use npm ci if rebuilding dependencies from the lockfile.

For a separately configured server, npm start runs build-client.js and server.js. Set a writable DATA_DIR, NODE_ENV=production, a random ADMIN_TOKEN of at least 24 characters and a separate SESSION_SECRET of at least 32 characters. Set HOST and PORT explicitly. The sample render.yaml is for staging review. Use a dedicated database and just one active writer. Never point a test instance at live data.

Optional cloud mode requires both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN. cloud.js reads legacy voxelcraft_files on first migration. New writes use compressed SQLite checkpoint blocks in vc_blocks and the current and previous manifests in vc_head. The server tries to sync every 20 seconds by default and on clean shutdown. An interrupted upload can leave the cloud copy behind the local database. A conflicting manifest or a failed integrity check requires investigation. Preserve the local folder before recovery. Inspect /readyz and the authenticated storage panel. Keep independent full backups. This synchronization path has been tested against a simulated remote using SQLite. A real Turso and Render migration still needs staging tests.

Test coverage includes asynchronous reconnect, database reopen, migration, rollback, ownership, expiry, integrity checks, 20 simulated clients and a synthetic 100,000-edit world. In-browser checks used Chromium on Linux at desktop and phone viewport sizes. Physical Windows hardware, phone GPUs, long network outages and real production traffic require separate testing.
