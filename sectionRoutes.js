export const sectionKeys=['home','advice','will','dreams','auctions','frequencies','movies','series','news'];
const paths={home:'canvas',advice:'advice',will:'comedy-will',dreams:'dreams',auctions:'auctions',frequencies:'frequencies',movies:'movie-stories',series:'series-stories',news:'latest-news',admin:'admin',login:'login'};
export const sectionUrl=(key,lang)=>'/' + lang + '/' + (paths[key]||'canvas');
export const sectionNames=lang=>lang==='ar'
 ? {home:'الصور والكانفاس',advice:'بورصة النصائح',will:'الوصايا الكوميدية',dreams:'مقبرة الأحلام',auctions:'المزاد',frequencies:'ترددات عشوائية',movies:'قصص الأفلام',series:'قصص المسلسلات',news:'آخر الأخبار'}
 : {home:'Canvas & photos',advice:'Advice Exchange',will:'Comedy Wills',dreams:'Dream Cemetery',auctions:'Auctions',frequencies:'Random Frequencies',movies:'Movie Stories',series:'Series Stories',news:'Latest News'};
