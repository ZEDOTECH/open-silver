/** Editorial fixtures for the explicitly labelled Silver furniture demo. */
export type DemoItem = {
  type: string;
  slug: string;
  zh: Record<string, unknown>;
  en: Record<string, unknown>;
  pages?: [any, any];
};
export const blogModel = {
  key: 'blog_posts',
  name: '部落格文章',
  nameEn: 'Blog',
  fields: [
    { key: 'title', label: '文章標題', type: 'text', required: true },
    {
      key: 'summary',
      label: '文章摘要',
      type: 'text',
      help: '顯示在文章列表與搜尋結果，建議 80 字以內。',
    },
    { key: 'body', label: '文章內文', type: 'richtext' },
    {
      key: 'image',
      label: '封面圖片',
      type: 'image',
      help: '顯示在列表與文章頂端，建議橫式 1600×900 像素。',
    },
    { key: 'author', label: '作者', type: 'text' },
    { key: 'date', label: '文章日期', type: 'date' },
  ],
};
export const illustrationNames = ['balance', 'flow', 'origin', 'living', 'materials'] as const;
export function demoItems(
  media: Record<string, string>,
  categories: Record<string, string>,
): DemoItem[] {
  const block = (type: string, id: string, props: Record<string, unknown>) => ({
    type,
    props: { id, ...props },
  });
  const hero = (id: string, title: string, body: string, eyebrow: string, button = '', href = '') =>
    block('Hero', id, { title, body, eyebrow, button, href, tone: 'light', spacing: 'generous' });
  const rich = (id: string, html: string, tone = 'light') =>
    block('RichText', id, { html, tone, spacing: 'normal' });
  const image = (id: string, title: string, body: string, key: string, en: boolean) =>
    block('ImageText', id, {
      title,
      body,
      image: media[key],
      alt: en
        ? 'Original furniture illustration for the Silver demo; not a product photograph.'
        : 'Silver 家具展示原創示意圖，非實際商品照片。',
      spacing: 'generous',
    });
  const list = (id: string, title: string, model: string) =>
    block('ContentList', id, {
      title,
      model,
      titleField: 'title',
      summaryField: 'summary',
      imageField: 'image',
      linkField: '',
      limit: 3,
    });
  const contact = (id: string, title: string, body: string) =>
    block('ContactForm', id, { title, body });
  const button = (id: string, label: string, href: string) => block('Button', id, { label, href });
  const page = (content: any[]) => ({
    schemaVersion: 1,
    root: { props: { brand: 'forest', font: 'sans' } },
    content,
  });
  const notice = (en: boolean) =>
    rich(
      'demo-disclosure',
      en
        ? '<p><strong>Demonstration brand.</strong> This furniture and lifestyle website demonstrates Silver. Products, specifications and illustrations are fictional examples, not items offered for sale or a client case study.</p>'
        : '<p><strong>示範品牌說明：</strong>本家具／生活網站用於展示 Silver 建站系統；產品、規格與圖片皆為示範素材，不是實際販售商品，也不是客戶案例。</p>',
    );
  const home = (en: boolean) =>
    page([
      hero(
        'hero',
        en ? 'Considered design.\nLasting impact.' : '以設計思考，\n讓日常更有可能。',
        en
          ? 'Explore a considered approach to working, gathering and living, one thoughtful detail at a time.'
          : '從工作、相聚到獨處，透過細膩的比例與材質，為每一天留出舒服的位置。',
        en ? 'DESIGNED FOR EVERYDAY' : '為每一天，留下剛好的空間',
        en ? 'Explore our collections' : '探索我們的產品',
        '/content/products',
      ),
      notice(en),
      image(
        'demo-home-living',
        en ? 'A room that grows with you' : '讓空間，跟著生活一起改變',
        en
          ? 'A compact desk, a flexible sofa and open shelving bring work and rest together. This original illustration shows one possible arrangement.'
          : '一張比例剛好的工作桌、一組可以重整動線的沙發，再搭配開放層架。以原創示意圖，呈現工作與休息共存的生活提案。',
        'living',
        en,
      ),
      list('products', en ? 'Made with intention' : '每個細節，都有用意', 'products'),
      rich(
        'statement',
        en
          ? '<h2>Good work begins with understanding.</h2><p>Start with your routines, the size of your room and the things you want to keep. A clear brief helps every design decision serve a purpose.</p>'
          : '<h2>好的成果，從理解開始。</h2><p>從日常習慣、空間尺度與想保留的物件開始，先理解需求，再決定材質與配置。每個細節，都應該回應真正的生活。</p>',
        'brand',
      ),
      list(
        'demo-home-journal',
        en ? 'Ideas for everyday spaces' : '把靈感，帶回日常',
        'blog_posts',
      ),
      image(
        'demo-home-build',
        en ? 'Would you like a website like this?' : '也想擁有可以自己更新的品牌網站？',
        en
          ? 'This is a Silver demonstration. A team can build a website around its brand with Silver, and update products, articles and pages through the content management system.'
          : '這是以 Silver 建置的示範網站。團隊可以用 Silver 依自己的品牌與需求建置網站，並自行更新產品、文章與頁面內容。',
        'balance',
        en,
      ),
      button(
        'demo-build-link',
        en ? 'Discuss your website' : '了解網站建置服務',
        '/build-with-silver',
      ),
      contact(
        'contact',
        en ? 'Let’s talk about your website.' : '一起，讓你的網站成形。',
        en
          ? 'For website enquiries, tell us your industry, required pages and features, reference websites, target schedule and budget range. Furniture on this site is for demonstration only.'
          : '如需建站服務，請提供產業、所需頁面與功能、參考網站、預計時程及預算區間。本網站家具內容僅供展示。',
      ),
    ]);
  const about = (en: boolean) =>
    page([
      hero(
        'about-hero',
        en ? 'Room for better everyday living.' : '為日常，留一個更好的位置。',
        en
          ? 'Silver Demo is a fictional furniture and lifestyle brand created to demonstrate how a complete business website works.'
          : 'Silver 示範家居 在這個網站中，是用來展示完整企業官網的家具／生活示範品牌。',
        'ABOUT / THE DEMO BRAND',
      ),
      notice(en),
      image(
        'demo-about-story',
        en ? 'Begin with the way you live' : '從生活方式，找到設計的起點',
        en
          ? 'The demo brand explores how thoughtful furniture can make small rooms feel more useful: a quiet place to work, an inviting seat and storage with room to breathe.'
          : '示範品牌從小空間的日常需求出發：一個能專心工作的角落、一張讓人放鬆的座椅，以及不壓迫視線的收納。讓家具支援生活，而不只是填滿空間。',
        'living',
        en,
      ),
      rich(
        'demo-about-values',
        en
          ? '<h2>Three ideas behind the collection</h2><h3>Proportion before decoration</h3><p>Consider circulation, reach and room size before choosing a piece.</p><h3>Materials you can understand</h3><p>Describe the surface, feel and care needs clearly so choices are easier to compare.</p><h3>Flexibility over time</h3><p>Choose arrangements that can adapt when routines and spaces change.</p>'
          : '<h2>三個設計理念</h2><h3>先看比例，再談裝飾</h3><p>先確認走道、伸手可及的範圍與空間尺度，讓物件放進房間後仍然好用。</p><h3>讓材質資訊說清楚</h3><p>清楚呈現表面質感、觸感與保養方式，幫助訪客理解每個系列的差異。</p><h3>為改變保留彈性</h3><p>讓配置能隨生活習慣與空間需求調整，減少一次到位卻難以改變的限制。</p>',
      ),
      image(
        'demo-about-materials',
        en ? 'See the details, understand the choices' : '看見細節，也理解選擇',
        en
          ? 'Wood tones, muted textiles and ceramic forms are illustrated here as a visual study. Actual materials and availability would be confirmed for a real project.'
          : '木質色調、低彩度織物與陶器輪廓，在這裡以示意圖呈現。真實專案的材質、供應與規格，應另行確認。',
        'materials',
        en,
      ),
      button(
        'demo-about-build',
        en ? 'Meet the website service behind this demo' : '了解這個網站背後的建站服務',
        '/build-with-silver',
      ),
    ]);
  const blog = (en: boolean) =>
    page([
      hero(
        'blog-hero',
        en ? 'Ideas for rooms that feel like you.' : '讓空間，更貼近日常。',
        en
          ? 'Practical starting points for choosing furniture, caring for materials and understanding design.'
          : '從家具挑選、材質保養到設計思考，分享可以帶回日常的實用起點。',
        'JOURNAL / IDEAS & STORIES',
      ),
      list('demo-blog-list', en ? 'Latest stories' : '最新文章', 'blog_posts'),
      rich(
        'demo-blog-note',
        en
          ? '<p>Editorial content and illustrations are created for this demonstration brand.</p>'
          : '<p>本區文章與插圖為示範品牌製作，供內容管理與網站展示使用。</p>',
      ),
    ]);
  const build = (en: boolean) =>
    page([
      hero(
        'demo-build-hero',
        en
          ? 'A website for your brand.\nContent your team can update.'
          : '打造品牌網站，\n交付後自己更新。',
        en
          ? 'This example service page shows how a studio can present website services built on Silver, tailoring design and functionality to each client business.'
          : '這是一個網站建置服務頁的範例，展示工作室如何以 Silver 內容管理系統為基礎，依客戶的品牌與需求完成網站設計、功能調整與上線。',
        'WEBSITE SERVICES',
        en ? 'Discuss your project' : '來聊聊你的網站',
        '#contact',
      ),
      rich(
        'demo-build-position',
        en
          ? '<h2>For businesses with something to show and share</h2><p>Company websites, product catalogues, service introductions and editorial sites. The furniture pages on this site are fictional examples of what a managed website can present, not a client portfolio or products for sale.</p>'
          : '<h2>適合需要展示與持續更新內容的企業</h2><p>企業形象官網、產品展示、服務介紹與文章經營網站，都可以從這套系統出發。本網站家具頁面是功能示範，不是客戶作品或販售商品。</p>',
      ),
      rich(
        'demo-build-capabilities',
        en
          ? '<h2>What your team can manage</h2><h3>Products and articles</h3><p>Update text and images, check a draft preview, then publish when ready.</p><h3>Pages built with prepared components</h3><p>Arrange supported sections and update their content. New component types and special functions are engineering work.</p><h3>Chinese and English content</h3><p>Maintain and publish each language separately. Translation is prepared by you or scoped as an additional service.</p>'
          : '<h2>交付後，你的團隊可以做什麼？</h2><h3>更新產品與文章</h3><p>修改文字與圖片，先儲存草稿與確認預覽，再決定何時發布。</p><h3>使用現成區塊編輯頁面</h3><p>調整支援的區塊順序與內容；新增區塊種類或特殊功能，另由工程師評估實作。</p><h3>管理中英文內容</h3><p>兩種語言分別編輯與發布。翻譯由你準備，或另外討論協助範圍。</p>',
        'brand',
      ),
      rich(
        'demo-build-process',
        en
          ? '<h2>How we work together</h2><h3>01 / Discovery</h3><p>Discuss your industry, audience, content and reference websites.</p><h3>02 / Scope and quote</h3><p>Confirm pages, design, functions, content responsibilities, price and schedule.</p><h3>03 / Build and review</h3><p>Implement the agreed website and review it together.</p><h3>04 / Launch and training</h3><p>Complete launch checks and provide the agreed handover and operating guidance.</p><p>Hosting, domain setup, maintenance and later changes are confirmed in the quote. No fixed delivery date or ongoing support is implied before agreement.</p>'
          : '<h2>合作流程</h2><h3>01 / 需求確認</h3><p>了解產業、客群、內容與參考網站。</p><h3>02 / 範圍報價</h3><p>確認頁面、設計、功能、內容分工、費用與時程。</p><h3>03 / 建置驗收</h3><p>依約定完成網站，安排檢視與驗收。</p><h3>04 / 上線教學</h3><p>完成上線檢查與約定的交付、操作說明。</p><p>主機、網域設定、維護與後續修改另依報價確認；未洽談前不預設固定交期或持續維護承諾。</p>',
      ),
      block('FAQ', 'demo-build-faq', {
        title: en ? 'Before we start' : '合作前常見問題',
        items: en
          ? [
              {
                question: 'Who prepares the content?',
                answer:
                  'You provide your logo, company information, product details and authorised images. Copywriting and asset preparation can be discussed separately.',
              },
              {
                question: 'Can the design and functions be customised?',
                answer:
                  'Yes, within an agreed scope. The four demo appearances illustrate options; custom layouts, integrations and new components are quoted separately.',
              },
              {
                question: 'Can my team update the website after launch?',
                answer:
                  'The CMS supports everyday content updates and prepared page components. Handover and training are confirmed in the quote.',
              },
              {
                question: 'Does this include shopping and payment?',
                answer:
                  'The current demo focuses on business content and enquiries. Checkout, payment, membership and other special workflows require a separate assessment.',
              },
              {
                question: 'How are maintenance and costs arranged?',
                answer:
                  'Pricing follows the agreed scope. Hosting, backups, monitoring and future changes are discussed explicitly before work starts.',
              },
            ]
          : [
              {
                question: '內容與圖片由誰準備？',
                answer:
                  '由你提供 Logo、公司資料、產品資訊與有使用權的圖片；文案整理與素材製作可另外討論。',
              },
              {
                question: '可以客製設計與功能嗎？',
                answer:
                  '可以依約定範圍調整。四種示範外觀用來說明呈現方式；特殊版型、第三方串接與新元件另行報價。',
              },
              {
                question: '交付後可以自行修改嗎？',
                answer: '日常內容與現成頁面區塊可由後台維護，交付方式與操作教學依報價確認。',
              },
              {
                question: '包含購物與付款嗎？',
                answer:
                  '目前示範以企業內容、產品展示與詢問為主。結帳、付款、會員及特殊流程需另行評估。',
              },
              {
                question: '費用與維護怎麼安排？',
                answer:
                  '依需求範圍報價；主機、備份、監控與後續修改的責任和費用，會在合作前逐項確認。',
              },
            ],
      }),
      rich(
        'demo-build-email',
        en
          ? '<p>Prefer email? Write to <a href="mailto:hello@example.com">hello@example.com</a>.</p>'
          : '<p>也可以直接寄信至 <a href="mailto:hello@example.com">hello@example.com</a>，提供你的建站需求。</p>',
      ),
      contact(
        'demo-build-contact',
        en ? 'Tell us about your project.' : '告訴我們你的需求。',
        en
          ? 'Please include your industry, required pages and features, reference websites, target schedule and budget range in your message.'
          : '請在訊息中提供產業、所需頁面與功能、參考網站、預計時程及預算區間，方便我們了解需求。',
      ),
    ]);
  const demoNoteZh =
    '<p><strong>示範資料：</strong>本產品、材質、尺寸與圖片僅供 Silver 系統展示，非實際販售商品；未宣稱認證、耐用度或供貨資訊。</p>';
  const demoNoteEn =
    '<p><strong>Demo data:</strong> Products, materials, dimensions and illustrations are fictional Silver examples, not items for sale. No certification, durability or availability is claimed.</p>';
  return [
    {
      type: 'site',
      slug: 'company',
      zh: {
        title: 'Silver 示範家居',
        tagline: '讓好的想法，成為日常。',
        email: 'hello@example.com',
        address: '台北市・Taipei',
        default_theme: 'studio',
        show_theme_switcher: true,
      },
      en: {
        title: 'Silver Demo',
        tagline: 'Good ideas, made everyday.',
        email: 'hello@example.com',
        address: 'Taipei, Taiwan',
        default_theme: 'studio',
        show_theme_switcher: true,
      },
    },
    {
      type: 'products',
      slug: 'balance',
      zh: {
        title: 'Balance 平衡系列',
        summary: '以溫潤木質桌面與俐落桌腳，為居家工作留一個安定的位置。',
        image: media.balance,
        category: categories.work,
        specification: '示範規格｜工作桌 W140 × D70 × H74 cm；橡木色貼皮桌面、霧黑金屬桌腳。',
        body:
          '<h2>讓工作與生活，各有剛好的位置</h2><p>Balance 以清楚的桌面比例與開放的桌下空間，示範居家工作區的配置方式。桌面可安排筆電、螢幕與日常物件，視線仍保持整潔。</p><h3>材質與細節</h3><p>橡木色貼皮表面搭配霧黑金屬桌腳，呈現溫暖與俐落的對比。配置時應依設備尺寸，另行確認承重、走線與電源位置。</p><h3>適用情境</h3><p>居家工作角落、個人工作室與小型辦公空間。選購前先量測通道及座椅後退空間，規格與特殊需求由實際供應商確認。</p>' +
          demoNoteZh,
      },
      en: {
        title: 'Balance Collection',
        summary: 'A warm wood-tone desk and clean-lined legs create a calm place to work at home.',
        image: media.balance,
        category: categories.work,
        specification:
          'Demo specification | Desk W140 × D70 × H74 cm; oak-tone veneer top, matte black metal legs.',
        body:
          '<h2>A considered place to work</h2><p>Balance illustrates a home workspace with a clear surface and open space below. Arrange a laptop, display and everyday essentials while keeping the desk visually calm.</p><h3>Materials and details</h3><p>An oak-tone veneer surface contrasts with matte black metal legs. Check load capacity, cable routing and power locations against the actual equipment and supplier specification.</p><h3>Where it fits</h3><p>Home work corners, individual studios and compact offices. Measure circulation and chair clearance before making a real purchase.</p>' +
          demoNoteEn,
      },
    },
    {
      type: 'products',
      slug: 'flow',
      zh: {
        title: 'Flow 流動系列',
        summary: '柔和織物與簡潔分區，示範能隨生活調整的客廳配置。',
        image: media.flow,
        category: categories.living,
        specification: '示範規格｜雙人沙發 W180 × D85 × H78 cm；鼠尾草綠織物、木質腳座。',
        body:
          '<h2>留出重新安排的可能</h2><p>Flow 以雙人沙發與低矮茶几，示範開放而舒適的相聚區域。低彩度織物呼應木質色調，讓閱讀、聊天與休息自然共存。</p><h3>觸感與配置</h3><p>示意採鼠尾草綠織物搭配木質腳座。可先以紙膠帶在地面標出外框，確認與茶几、門片和走道的距離。</p><h3>適用情境</h3><p>小型客廳、閱讀角落與工作室接待區。實際布料清潔方式、坐感與可拆洗設計，以真實商品說明為準。</p>' +
          demoNoteZh,
      },
      en: {
        title: 'Flow Collection',
        summary:
          'Muted textiles and simple zoning illustrate a living area that can evolve with your routines.',
        image: media.flow,
        category: categories.living,
        specification:
          'Demo specification | Two-seat sofa W180 × D85 × H78 cm; sage textile, timber feet.',
        body:
          '<h2>Leave room to rearrange</h2><p>Flow pairs a two-seat sofa with a low table to illustrate an open place for conversation, reading and rest. Muted textiles sit comfortably alongside warm wood tones.</p><h3>Texture and placement</h3><p>The illustration uses sage upholstery and timber feet. Mark the footprint on the floor first and check clearances to doors, tables and walkways.</p><h3>Where it fits</h3><p>Compact living rooms, reading corners and studio reception areas. Cleaning instructions, comfort and removable covers must be confirmed for an actual product.</p>' +
          demoNoteEn,
      },
    },
    {
      type: 'products',
      slug: 'origin',
      zh: {
        title: 'Origin 原點系列',
        summary: '以開放層架與自然色調，讓收納成為空間留白的一部分。',
        image: media.origin,
        category: categories.living,
        specification: '示範規格｜開放層架 W100 × D35 × H160 cm；橡木色貼皮層板與木質立柱。',
        body:
          '<h2>把物件留下，也把空間留住</h2><p>Origin 以開放層架整理書籍、盒裝物與日常收藏。不同高度的物件搭配適度留白，讓收納與展示取得平衡。</p><h3>材質與使用</h3><p>示意採橡木色貼皮層板與木質立柱，搭配織物收納盒與陶器。擺放重物、安裝固定件及防傾倒措施，需遵循實際產品指引。</p><h3>適用情境</h3><p>生活空間、書房與展示角落。量測踢腳板、插座與牆面條件後，再確認適合的深度和高度。</p>' +
          demoNoteZh,
      },
      en: {
        title: 'Origin Collection',
        summary: 'Open shelving and natural tones make storage part of a room’s breathing space.',
        image: media.origin,
        category: categories.living,
        specification:
          'Demo specification | Open shelf W100 × D35 × H160 cm; oak-tone veneer shelves and timber uprights.',
        body:
          '<h2>Keep what matters, leave room around it</h2><p>Origin illustrates open storage for books, boxes and everyday collections. Varying object heights and deliberate gaps balance display with practical storage.</p><h3>Materials and use</h3><p>Oak-tone veneer shelves and timber uprights are shown with textile boxes and ceramics. Follow the actual supplier’s load limits, installation and anti-tip instructions.</p><h3>Where it fits</h3><p>Living areas, studies and display corners. Check skirting boards, outlets and wall conditions before selecting depth and height.</p>' +
          demoNoteEn,
      },
    },
    {
      type: 'services',
      slug: 'consulting',
      zh: {
        title: '選品諮詢',
        summary: '從生活需求與空間尺度，整理家具選擇的方向。',
        body: '<h2>先釐清需要，再比較選項</h2><p>這項示範服務以使用人數、日常活動與現有家具為起點，整理尺寸、材質與預算條件。</p><h3>討論內容</h3><ul><li>使用情境與優先需求</li><li>空間量測與動線檢查</li><li>產品資訊與保養條件比較</li></ul><p>示範流程：提供需求與平面資訊、整理選項、確認待釐清問題。非實際家具服務報價；建站需求請前往網站建置服務頁。</p>',
      },
      en: {
        title: 'Furniture selection consultation',
        summary:
          'Organise furniture choices around everyday needs and the dimensions of your space.',
        body: '<h2>Understand the brief before comparing options</h2><p>This example service starts with the number of users, daily activities and existing furniture to identify size, material and budget considerations.</p><h3>Discussion points</h3><ul><li>Activities and priorities</li><li>Room measurements and circulation</li><li>Product information and care requirements</li></ul><p>Example process: share the brief and layout, review options, then clarify open questions. This is not a live furniture service offer. For a website, visit Website Services.</p>',
      },
    },
    {
      type: 'services',
      slug: 'space-planning',
      zh: {
        title: '空間搭配',
        summary: '用家具、材質與留白，整理工作與生活的動線。',
        body: '<h2>讓每個區域都有清楚的用途</h2><p>示範將工作、收納與休息分區，透過家具尺度、色調及位置，討論一個空間可以如何使用。</p><h3>討論內容</h3><ul><li>區域配置與走道</li><li>家具尺寸及色調搭配</li><li>既有物件的保留與調整</li></ul><p>示意不包含施工圖、法規或現場丈量承諾；真實專案應由合適專業人員確認。</p>',
      },
      en: {
        title: 'Space and furniture planning',
        summary: 'Use furniture, materials and breathing space to connect work and everyday life.',
        body: '<h2>Give each area a clear purpose</h2><p>This example explores zones for working, storing and relaxing through furniture size, tone and position.</p><h3>Discussion points</h3><ul><li>Zones and circulation</li><li>Furniture dimensions and colour relationships</li><li>Keeping and rearranging existing pieces</li></ul><p>The illustration does not promise construction drawings, regulatory advice or site measurement. Real projects need appropriate professional review.</p>',
      },
    },
    {
      type: 'services',
      slug: 'business-projects',
      zh: {
        title: '企業採購',
        summary: '將辦公與接待需求，整理成可討論的品項清單。',
        body: '<h2>讓多人使用的需求說清楚</h2><p>以小型辦公室與接待空間為示範，整理數量、配置、維護與交付條件，協助團隊在比較品項前建立共同基準。</p><h3>需求清單</h3><ul><li>空間用途、使用人數與數量</li><li>材質與維護要求</li><li>交付地點、時程與安裝條件</li></ul><p>本段僅示範企業服務內容呈現，不代表實際供貨、庫存或交期承諾。</p>',
      },
      en: {
        title: 'Business procurement planning',
        summary: 'Turn office and reception requirements into a clear list for discussion.',
        body: '<h2>Make shared-space requirements explicit</h2><p>This small-office example organises quantities, layout, maintenance and delivery requirements before comparing items.</p><h3>Brief checklist</h3><ul><li>Room purpose, users and quantities</li><li>Materials and maintenance needs</li><li>Delivery location, schedule and installation conditions</li></ul><p>This is example business-service content, not a statement of stock, supply or delivery commitments.</p>',
      },
    },
    {
      type: 'news',
      slug: 'new-chapter',
      zh: {
        title: '讓品牌的下一章，從更好的體驗開始',
        summary: '從產品、品牌故事到內容更新，探索這個 Silver 示範網站的完整動線。',
        image: media.living,
        body: '<h2>一個可以持續整理內容的網站</h2><p>這次示範以家具與生活品牌為情境，將三個產品系列、品牌理念與文章串成完整的瀏覽體驗。訪客可以從首頁認識品牌，再深入產品細節與相關知識。</p><h3>前台看到成果，後台管理內容</h3><p>相同內容可搭配四種示範外觀。文字、圖片與中英文內容由後台分別維護，透過草稿、預覽與發布流程確認更新。</p><h3>想替自己的品牌建站？</h3><p>家具、圖片與規格為示範資料，非客戶案例或商品販售資訊。若你需要企業官網、產品展示或內容網站，可以參考網站建置服務頁的範例，了解如何呈現服務內容。</p>',
      },
      en: {
        title: 'A new chapter, thoughtfully designed',
        summary:
          'Explore a complete Silver demo journey, from products and brand stories to everyday content updates.',
        image: media.living,
        body: '<h2>A website with room for ongoing content</h2><p>This furniture and lifestyle example brings three collections, brand ideas and editorial stories into one browsing journey. Visitors can start with the brand and move into product details and related ideas.</p><h3>Results on the website, content in the CMS</h3><p>The same content works across four demo appearances. Text, images and each language are managed through drafts, previews and publication.</p><h3>Building your own brand website?</h3><p>Furniture, illustrations and specifications are fictional examples, not a client case or sales offer. For a company site, product catalogue or editorial website, see the Website Services page for an example of how to present your offering.</p>',
      },
    },
    {
      type: 'blog_posts',
      slug: 'small-space-furniture',
      zh: {
        title: '小空間家具挑選：先留動線，再決定尺寸',
        summary: '從量測、日常活動與收納需求開始，讓有限空間保有餘裕。',
        image: media.living,
        author: 'Silver 示範編輯',
        date: '2026-10-26',
        body: '<h2>先想清楚，空間每天要做什麼</h2><p>小空間不一定需要更少家具，而是需要清楚的優先順序。先列出工作、用餐、休息與收納等活動，確認哪些每天發生、哪些可以共用位置。</p><h2>量外框，也量使用範圍</h2><p>除了桌子或沙發本身，還要考慮椅子後退、門片開啟與走路的位置。可用紙膠帶在地面標出家具外框，實際走一遍，再確認比例是否舒服。</p><h2>把收納分成常用與偶爾使用</h2><p>常用物品放在容易取得的位置；偶爾使用的物品集中收納。開放層架不必填滿，適度留白能幫助辨識物件，也方便日後調整。</p><h2>讓配置有下一步</h2><p>先放入最重要的家具，觀察生活習慣後再補齊其他物件。本網站 Balance、Flow、Origin 為示範系列，可用來理解不同尺度與用途；真實尺寸與使用限制應依實際商品確認。</p>',
      },
      en: {
        title: 'Furniture for small spaces: circulation before dimensions',
        summary:
          'Start with measurements, daily activities and storage needs to keep a compact room comfortable.',
        image: media.living,
        author: 'Silver Demo Editorial',
        date: '2026-10-26',
        body: '<h2>Start with what happens every day</h2><p>A compact room needs clear priorities. List working, eating, resting and storage activities, then identify what happens daily and what can share a location.</p><h2>Measure use, not only the footprint</h2><p>Allow for a chair moving back, a door opening and people walking past. Mark furniture outlines on the floor with tape and walk through the arrangement before deciding.</p><h2>Separate everyday and occasional storage</h2><p>Keep frequent items within easy reach and group occasional items together. Leave gaps on open shelves so objects are easy to identify and rearrange.</p><h2>Leave room for the next decision</h2><p>Place essential pieces first, observe your routines and add others later. Balance, Flow and Origin are fictional examples for comparing uses; confirm real dimensions and limits with the actual supplier.</p>',
      },
    },
    {
      type: 'blog_posts',
      slug: 'material-care',
      zh: {
        title: '家具材質與保養：從辨識表面開始',
        summary: '木質表面與織物的日常整理，先看材質說明，再選擇清潔方式。',
        image: media.materials,
        author: 'Silver 示範編輯',
        date: '2026-10-26',
        body: '<h2>外觀看起來相似，照顧方式可能不同</h2><p>實木、貼皮與其他飾面可能有接近的色調，但對水分、熱度與清潔劑的反應不一定相同。保留商品說明，先辨識表面處理，再決定清潔方式。</p><h2>日常整理，先從溫和方式開始</h2><p>依產品指引使用合適的軟布，避免讓水分長時間停留。杯具與熱食是否需要隔墊、表面是否可使用特定保養品，都應以製造商說明為準。</p><h2>織物先確認清潔標示</h2><p>可拆下的布套不一定可水洗。先確認標示、色牢度與乾燥方式；遇到污漬時，避免在不清楚材質的情況下大範圍使用清潔劑。</p><h2>把保養條件納入選擇</h2><p>如果家中有孩童、寵物或高頻使用需求，除了外觀，也應比較清潔限制與替換方式。本文為一般性示範內容，實際維護請遵循商品指引。</p>',
      },
      en: {
        title: 'Furniture materials and care: identify the surface first',
        summary:
          'Read material and care instructions before choosing how to clean wood-tone surfaces and textiles.',
        image: media.materials,
        author: 'Silver Demo Editorial',
        date: '2026-10-26',
        body: '<h2>Similar appearances can need different care</h2><p>Solid wood, veneer and other finishes can look alike but respond differently to moisture, heat and cleaning products. Keep the product instructions and identify the finish first.</p><h2>Begin with the recommended gentle method</h2><p>Use a suitable soft cloth as directed and avoid leaving moisture on surfaces. Follow the manufacturer’s guidance for mats, hot objects and care products.</p><h2>Check textile labels</h2><p>A removable cover is not necessarily washable. Check the cleaning label, colourfastness and drying instructions before treating stains or using a cleaner across a large area.</p><h2>Include care in the decision</h2><p>For children, pets or frequent use, compare cleaning restrictions and replacement options alongside appearance. This is general demo editorial content; actual product instructions take priority.</p>',
      },
    },
    {
      type: 'blog_posts',
      slug: 'design-for-everyday',
      zh: {
        title: '品牌設計理念：讓每個細節回應日常',
        summary: '從比例、材質資訊與彈性配置，理解這個示範品牌的設計思考。',
        image: media.origin,
        author: 'Silver 示範編輯',
        date: '2026-10-26',
        body: '<h2>設計從問題開始</h2><p>一件家具放進房間後，是否方便拿取物品、是否影響動線、是否符合使用習慣，都比單獨觀看時的造型更具體。示範品牌把這些問題放在選擇之前。</p><h2>比例讓用途更清楚</h2><p>工作桌、沙發與層架各自有不同任務。透過高度、深度與周圍留白，可以幫助使用者理解一個區域應該如何使用。</p><h2>把資訊說明白，也是設計的一部分</h2><p>規格、材質與維護條件應該容易找到。這個網站使用一致的產品列表與詳情結構，示範如何讓訪客從印象走向理解。</p><h2>讓網站也能持續調整</h2><p>品牌會成長，內容也會改變。透過 Silver 的後台整理產品、文章與頁面，示範企業如何持續維護自己的網站。所有家具內容均為展示用途；實際建站服務請見網站建置頁。</p>',
      },
      en: {
        title: 'Design for everyday life: give each detail a purpose',
        summary:
          'Explore the demo brand’s approach to proportion, clear material information and flexible arrangements.',
        image: media.origin,
        author: 'Silver Demo Editorial',
        date: '2026-10-26',
        body: '<h2>Design begins with a question</h2><p>Can people reach what they need? Does a piece interrupt circulation? Does it suit daily routines? The demo brand places these practical questions before standalone appearance.</p><h2>Proportion explains purpose</h2><p>A desk, sofa and shelf have different tasks. Height, depth and the space around them help people understand how each area works.</p><h2>Clear information is part of design</h2><p>Dimensions, materials and care requirements should be easy to find. Consistent product lists and detail pages illustrate the journey from a first impression to understanding.</p><h2>Let the website evolve as well</h2><p>Brands grow and content changes. Silver demonstrates managing products, stories and pages through a CMS. Furniture is illustrative only; real website services are described on Website Services.</p>',
      },
    },
    {
      type: 'pages',
      slug: 'home',
      zh: { title: '首頁' },
      en: { title: 'Home' },
      pages: [home(false), home(true)],
    },
    {
      type: 'pages',
      slug: 'about',
      zh: { title: '關於我們' },
      en: { title: 'About' },
      pages: [about(false), about(true)],
    },
    {
      type: 'pages',
      slug: 'blog',
      zh: { title: '部落格' },
      en: { title: 'Journal' },
      pages: [blog(false), blog(true)],
    },
    {
      type: 'pages',
      slug: 'build-with-silver',
      zh: { title: '網站建置服務' },
      en: { title: 'Website Services' },
      pages: [build(false), build(true)],
    },
  ];
}
