const validHttps = value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname && !/\s/.test(value) && value.length <= 2000;
  } catch { return false; }
};

export function validateNews(form, status = form.status) {
  const errors = {};
  const sources = [];
  if (form.title.trim().length < 3 || form.title.trim().length > 180) errors.title = ['اكتب عنوانًا من ٣ إلى ١٨٠ حرفًا.', 'Enter a title between 3 and 180 characters.'];
  if (!form.author_name.trim()) errors.author_name = ['اكتب اسم الكاتب العام.', 'Enter a public author name.'];
  if (form.reason.trim().length < 5 || form.reason.trim().length > 500) errors.reason = ['اكتب سبب القرار من ٥ إلى ٥٠٠ حرف.', 'Enter a reason between 5 and 500 characters.'];
  if ((form.cover && !validHttps(form.cover)) || (status === 'published' && !form.cover)) errors.cover = ['ارفع صورة غلاف أو أضف رابط HTTPS صالحًا.', 'Upload a cover or enter a valid HTTPS URL.'];
  if (status === 'published' && form.excerpt.trim().length < 10) errors.excerpt = ['أضف وصفًا قصيرًا من ١٠ أحرف على الأقل.', 'Add a description of at least 10 characters.'];
  if (status === 'published' && form.body.trim().length < 50) errors.body = ['أضف نص الخبر من ٥٠ حرفًا على الأقل.', 'Add at least 50 characters of news text.'];
  let invalid = false;
  for (const line of form.sourceText.split('\n').filter(x => x.trim())) {
    const separator = line.indexOf('|');
    const url = separator < 0 ? line.trim() : line.slice(separator + 1).trim();
    const name = separator < 0 && validHttps(url)
      ? new URL(url).hostname.replace(/^www\./, '')
      : line.slice(0, separator).trim();
    if (separator === 0 || !name || name.length > 120 || !validHttps(url)) invalid = true;
    else sources.push({name, url});
  }
  if (invalid || sources.length > 15 || (status === 'published' && !sources.length)) errors.sources = ['أضف رابط HTTPS واحدًا على الأقل، كل رابط في سطر. يمكنك أيضًا كتابة اسم المصدر | الرابط. الحد ١٥ مصدرًا.', 'Add at least one HTTPS URL, one per line. You may also use Name | URL. Maximum 15 sources.'];
  return {errors, sources};
}
