import Link from 'next/link';

export const metadata = {
  title: 'Case study: turning a manual UX review into a working audit tool'
};

const SAMPLE_RUN_ID = process.env.SAMPLE_RUN_ID ?? '';

const findings = [
  ['Homepage', 'The poetic headline comes before any concrete offer; the two farm locations and their seasons sit far down the page; impact numbers appear only in the footer band.', 'High'],
  ['Volunteer', 'The page says the 2026 season has closed while other blocks still say "check back soon", and there is no form or email box to join a 2027 list.', 'High'],
  ['Homepage and Volunteer', 'The seasons are known but no single next available session is shown anywhere.', 'High'],
  ['Events', 'Three event cards, all past, and a festival page still asking for gifts against a goal that closed.', 'High'],
  ['Hunger relief', 'The "I need food today" route is not the first thing on the page, and the partner agencies carry no hours or phone numbers.', 'High'],
  ['Give', 'Eight giving routes carry similar weight on one long page, so the monthly option and its value are buried.', 'Medium'],
  ['Press and news', 'Eighteen press items, the newest months old, each behind a repeated "read more".', 'Medium'],
  ['Contact', 'Addresses, phone and two inboxes, but no opening hours, no staff names, and the message form only appears after scrolling.', 'Medium'],
  ['Site-wide', 'Measured contrast 3.93:1 on the orange menu bar and 2.76:1 on the green give button, eight of nine homepage images with empty alt text, and a phone viewport that blocks pinch zoom.', 'Medium'],
  ['Get involved', 'A generic paragraph of aims, then the same three cards as the homepage, so the page has no next step of its own.', 'Low']
];

export default function CaseStudyPage() {
  return (
    <article className="prose">
      <p className="breadcrumb">
        <Link href="/">Home</Link> / case study
      </p>
      <h1>From a hand-written review to a working tool</h1>
      <p className="lede">
        In December 2026 I reviewed the Community Harvest Project site for Lean Impact Alliance by
        hand: nine pages, two viewports, every finding written against the page it was seen on. That
        review is the case study this tool was built from. This page explains what the manual review
        cost, what it found, and what changed when the same work became software.
      </p>

      <div className="notice">
        The written review is published at{' '}
        <a href="https://moamen-altanahy.github.io/reports/lean-impact-community-harvest.html">
          moamen-altanahy.github.io/reports/lean-impact-community-harvest.html
        </a>
        . {SAMPLE_RUN_ID ? (
          <>
            The tool&apos;s own run on the same site is{' '}
            <Link href={`/runs/${SAMPLE_RUN_ID}`}>here</Link>.
          </>
        ) : null}
      </div>

      <h2>The problem with the manual review</h2>
      <p>
        The review was honest and specific, and it took most of a day. That is the problem: a day per
        site does not scale to a client list, and the result cannot be re-run next month to show
        whether anything improved. Two of its findings were measurements, not opinions, the 3.93:1
        contrast on the menu bar and the 2.76:1 on the give button, and measurements are exactly what
        software should do instead of a person.
      </p>

      <h2>What the tool does</h2>
      <ol>
        <li>Fetches the page the way a visitor would, with a public-host guard, a redirect budget and a byte cap.</li>
        <li>Runs eleven rules over the document and its CSS: the deployed app does this in its own TypeScript engine, and the same rule set exists as a Spring Boot service that any JVM host can run from <code>engine/</code>. A CI job boots that service and proves both produce identical findings.</li>
        <li>Scores the page, stores the run with every finding and its evidence, and renders the report.</li>
      </ol>
      <p>
        The rule set is the review&apos;s own list of finding classes: contrast, missing alt text,
        unlabelled fields, heading order, tap-target size, form errors, keyboard traps, blocked pinch
        zoom, link purpose, page language and landmarks. Each finding carries the selector, the
        measured values, the snippet, why it matters, and the fix.
      </p>

      <h2>The ten findings that shaped the rules</h2>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Page</th>
            <th scope="col">Finding</th>
            <th scope="col">Priority</th>
          </tr>
        </thead>
        <tbody>
          {findings.map(([page, finding, priority]) => (
            <tr key={page + finding.slice(0, 12)}>
              <td>{page}</td>
              <td>{finding}</td>
              <td>
                <span className={`chip chip-${priority.toLowerCase()}`}>{priority}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>What changed when it became software</h2>
      <ul>
        <li>
          <strong>Time.</strong> A run takes seconds, including the fetch, instead of a working day.
        </li>
        <li>
          <strong>Repeatability.</strong> The same URL re-run next month gives a comparable score, so
          a client can see progress rather than take a reviewer&apos;s word for it.
        </li>
        <li>
          <strong>Evidence.</strong> The contrast numbers, the alt-text count and the element list are
          stored, not retyped into a document.
        </li>
        <li>
          <strong>Limits stated, not hidden.</strong> Static analysis cannot see what a script does
          after load, so layout-dependent rules read the declared CSS and say so. The manual review
          made the same caveat about emulated phone viewports.
        </li>
      </ul>

      <h2>What the tool does not do</h2>
      <p>
        It does not judge content strategy, tone, or whether the offer on the page is any good. Those
        were the strongest parts of the manual review, the observation that the poetic headline came
        before any concrete offer, and no rule can produce them. The tool replaces the measuring, not
        the thinking.
      </p>

      <h2>مراجعة الموقع بالعربية</h2>
      <p>
        المراجعة الأصلية كانت يدوية: تسع صفحات، على شاشة سطح مكتب وشاشة هاتف، وكل ملاحظة مكتوبة على
        الصفحة التي شوهدت فيها، واستغرقت معظم يوم. وهذا هو المشكلة: يوم كامل لكل موقع لا يتوسّع، والنتيجة
        لا يمكن إعادة تشغيلها بعد شهر لمعرفة هل تحسّن شيء.
      </p>
      <p>
        الأدوات التي بُنيت من هذه المراجعة تفعل القياس آليًا: تُحضِر الصفحة، وتفحص HTML وCSS، وتُصدر
        تقريرًا بدرجة من 100، وكل ملاحظة فيه تحمل العنصر والقيمة المقيسة والإصلاح. أبرز ما وجدته
        المراجعة اليدوية، وضعف التباين 3.93:1 في شريط القائمة و2.76:1 في زر التبرّع، وثماني صور من تسع
        بنص بديل فارغ، ومنع التكبير بإصبعين، صار الآن يُقاس ويُسجَّل في قاعدة بيانات، لا يُكتب بيد.
      </p>
      <p>
        وما لا تفعله الأداة هو الحكم على المحتوى والعرض: أن العنوان الشعري يسبق أي عرض ملموس، وأن صفحة
        التطوّع تقول إن الموسم انتهى. هذه تبقى حكمًا بشريًا، والأداة تحل مكان القياس لا مكان التفكير.
      </p>

      <h2>Read the review itself</h2>
      <p>
        <a className="btn btn-secondary" href="https://moamen-altanahy.github.io/reports/lean-impact-community-harvest.html">
          The written Community Harvest review
        </a>
      </p>
    </article>
  );
}
