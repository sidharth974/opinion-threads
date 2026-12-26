import assert from 'node:assert/strict';
import { parseFeed, splitPublisher, similarTitles, findBlocked, isoSeconds, validateDraft, stripTags, isAllowedCover } from '../functions/_shared/content.ts';

const rss = `<rss><channel><item><title><![CDATA[India beat Australia in thrilling T20 - ESPNcricinfo]]></title><link>https://x.test/a</link><guid isPermaLink="false">g1</guid><description>&lt;p&gt;Great &amp;amp; fun match&lt;/p&gt;</description><pubDate>Wed, 10 Dec 2026 10:00:00 GMT</pubDate><source url="https://e">ESPNcricinfo</source></item></channel></rss>`;
const items = parseFeed(rss);
assert.equal(items.length, 1);
assert.equal(items[0].title, 'India beat Australia in thrilling T20 - ESPNcricinfo');
assert.equal(items[0].id, 'g1'); assert.equal(items[0].source, 'ESPNcricinfo');
assert.equal(splitPublisher(items[0].title).publisher, 'ESPNcricinfo');
const atom = `<feed><entry><title>Hello &amp; welcome</title><link href="https://y.test/p"/><id>tag:1</id><summary>Sum</summary></entry></feed>`;
assert.equal(parseFeed(atom)[0].title, 'Hello & welcome'); assert.equal(parseFeed(atom)[0].link, 'https://y.test/p');
assert.ok(similarTitles('Virat Kohli smashes century in Mumbai ODI', 'Kohli smashes a century at Mumbai ODI match'));
assert.ok(!similarTitles('New iPhone launch event date announced', 'Mumbai ODI century by Kohli'));
const blocked = ['election', 'war', 'communis', 'dies'];
assert.equal(findBlocked('Warriors win the final', blocked), null);
assert.equal(findBlocked('Election results today', blocked), 'election');
assert.equal(findBlocked('A communist party meet', blocked), 'communis');
assert.equal(findBlocked('Legend dies at 80', blocked), 'dies');
assert.equal(isoSeconds('PT1M30S'), 90); assert.equal(isoSeconds('PT45S'), 45); assert.equal(isoSeconds('PT1H2M'), 3720);
assert.equal(stripTags('<b>A</b> &amp; B'), 'A & B');
assert.ok(isAllowedCover('https://i.ytimg.com/vi/abc/hq.jpg')); assert.ok(!isAllowedCover('https://evil.com/x.jpg'));
const good = JSON.stringify({ skip: false, question: 'Is T20 the best cricket format?', description: 'India won a close one today.', options: ['Yes', 'No'], category: 'sports' });
const d = validateDraft('```json\n' + good + '\n```', blocked, null); assert.ok(typeof d !== 'string'); if (typeof d !== 'string') { assert.equal(d.category, 'Sports'); assert.equal(d.poll_options[1].id, 'b'); }
assert.equal(validateDraft('nope', blocked, null), 'bad_json');
assert.equal(validateDraft(JSON.stringify({ skip: true }), blocked, null), 'ai_skipped');
assert.equal(validateDraft(JSON.stringify({ question: 'Who wins the election this year?', options: ['A', 'B'] }), blocked, null), 'blocked:election');
assert.equal(validateDraft(JSON.stringify({ question: 'Is this a great film? See https://x.co', options: ['A', 'B'] }), blocked, null), 'contains_link');
assert.equal(validateDraft(JSON.stringify({ question: 'Is this a great film to watch?', options: ['A', 'a'] }), blocked, null), 'duplicate_options');
assert.equal(validateDraft(JSON.stringify({ question: 'Short?', options: ['A', 'B'] }), blocked, null), 'bad_question_length');
console.log('content helpers OK');

// Hindi + article are optional extras: a good English poll survives a bad Hindi block.
{
  const base = { question: 'Is this a great film to watch?', description: 'A short context line.', options: ['Yes', 'No'], category: 'Sports' };
  const art = 'This question is about films. '.repeat(10);
  const ok = validateDraft(JSON.stringify({ ...base, article: art, hi: { question: 'क्या यह फिल्म देखने लायक है?', description: 'संक्षिप्त जानकारी।', options: ['हाँ', 'नहीं'], article: 'यह सवाल फिल्मों के बारे में है। '.repeat(10) } }), blocked, null);
  assert.ok(typeof ok !== 'string'); if (typeof ok !== 'string') { assert.equal(ok.i18n?.hi.options[1], 'नहीं'); assert.ok(ok.article); }
  const bad = validateDraft(JSON.stringify({ ...base, hi: { question: 'english only question here', options: ['a'] } }), blocked, null);
  assert.ok(typeof bad !== 'string'); if (typeof bad !== 'string') { assert.equal(bad.i18n, null); assert.equal(bad.article, null); }
}
console.log('hindi/article OK');
