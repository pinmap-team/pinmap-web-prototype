/* Date and category summaries shared by the map course list. */
const PinmapMapCourseList = (() => {
  const utcDay = value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const [, year, month, day] = match.map(Number);
    const timestamp = Date.UTC(year, month - 1, day);
    const parsed = new Date(timestamp);
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day ? timestamp : null;
  };
  const daysUntil = (date, today = new Date()) => {
    const target = utcDay(date);
    if (target == null) return null;
    const current = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((target - current) / 86400000);
  };
  const dDay = difference => difference == null || difference < 0 ? '' : difference === 0 ? 'D-day' : `D-${difference}`;
  const categories = places => [...new Set((places || []).map(place => PinmapCategories.of(place.sourceItem || place).label))];
  const group = (courses, today = new Date()) => {
    const entries = (courses || []).map(course => ({ ...course, daysUntil: daysUntil(course.date, today) }));
    return {
      upcoming: entries.filter(entry => entry.daysUntil == null || entry.daysUntil >= 0).sort((a, b) => (a.daysUntil ?? Infinity) - (b.daysUntil ?? Infinity)),
      past: entries.filter(entry => entry.daysUntil < 0).sort((a, b) => b.daysUntil - a.daysUntil)
    };
  };
  const card = (saved, escape, { source = 'map', selected = false } = {}) => {
    const categoryText = categories(saved.places).join(' · ');
    const dayLabel = dDay(saved.daysUntil);
    const accessibleLabel = [saved.title, dayLabel, categoryText, `장소 ${saved.places.length}곳 코스 열기`].filter(Boolean).join(', ');
    const action = source === 'saved' ? `data-course-open="${escape(saved.id)}"` : `data-lm="open-course" data-course-id="${escape(saved.id)}"`;
    return `<button type="button" class="lm-drawn-course-card${selected?' is-selected':''}" ${action} aria-label="${escape(accessibleLabel)}"><span class="lm-drawn-course-copy"><strong>${escape(saved.title)}</strong><span class="lm-drawn-course-date"><small>${escape(saved.date.replace(/-/g,'/'))}</small>${dayLabel?`<b>${escape(dayLabel)}</b>`:''}</span><span class="lm-drawn-course-categories" title="${escape(categoryText)}">${escape(categoryText||'장소 분류 없음')}</span></span><span class="lm-drawn-course-map course-map-pattern${saved.places.some(place=>place.lat!=null&&place.lng!=null)?'':' is-empty'}" data-course-map="${escape(saved.id)}" role="img" aria-label="${escape(saved.title)} 경로 미리보기"></span></button>`;
  };
  const section = (title, courses, emptyText, escape, options = {}) =>
    `<section class="lm-drawn-course-group" aria-label="${title}"><h3>${title} <span>${courses.length}</span></h3>${courses.length?courses.map(course=>card(course,escape,{...options,selected:course.id===options.selectedId})).join(''):`<p class="lm-drawn-course-group-empty">${emptyText}</p>`}</section>`;
  return Object.freeze({ daysUntil, dDay, categories, group, card, section });
})();
if (typeof window !== 'undefined') window.PinmapMapCourseList = PinmapMapCourseList;
if (typeof module !== 'undefined') module.exports = PinmapMapCourseList;
