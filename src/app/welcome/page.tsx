import "@/styles/landing.css";
import type { Metadata } from "next";
import Link from "next/link";
import { DemoSheet } from "@/components/landing/DemoSheet";
import { APP_NAME } from "@/lib/brand";
import type { Cover } from "@/lib/types";

export const metadata: Metadata = { title: { absolute: APP_NAME } };

const STEPS = [
  ["कहानी डालो", "एडमिन Word या text फाइल अपलोड करता है, या सीधा पेस्ट कर देता है।"],
  ["साथ में बदलो", "पूरी टीम एक ही एपिसोड पर काम करती है। किसी का लिखा हुआ नहीं मिटता।"],
  ["लाइन पर बात करो", "गलती, सुझाव, सवाल या वॉइस-ओवर का नोट, सीधे उसी लाइन पर।"],
  ["फाइनल करो", "सारे नोट हल हो जाएं, तो एपिसोड फाइनल कर दो।"],
];

const BOOKS: [Cover, string, string][] = [
  ["neela", "आखिरी ट्रेन", "सस्पेंस"],
  ["gulabi", "गुलाबी चिट्ठी", "प्रेम कहानी"],
  ["mehndi", "तीसरी मंजिल", "हॉरर"],
  ["jamuni", "नौ बजे की चाय", "कॉमेडी"],
];

export default function Welcome() {
  return (
    <div className="landing" lang="hi">
      <header className="hero">
        <nav className="hero-bar">
          <span className="brand">{APP_NAME}</span>
          <Link href="/login" className="hero-login">
            Log in
          </Link>
        </nav>
        <div className="hero-text">
          <h1>एक कहानी, कई कलम</h1>
          <p>पूरी टीम एक ही कहानी पर साथ काम करे: पढ़े, बदले और हर लाइन पर नोट लगाए।</p>
          <Link href="/login" className="btn main">
            Log in
          </Link>
          <small lang="en">Your admin creates your account for you.</small>
        </div>
        <DemoSheet />
      </header>

      <main>
        <section>
          <h2>काम कैसे चलता है</h2>
          <ol className="how">
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <b aria-hidden>{i + 1}</b>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2>जितनी चाहो उतनी कहानियां</h2>
          <p className="lead">हर कहानी की अपनी टीम, अपने एपिसोड और अपना कवर।</p>
          <ul className="covers" aria-label="कहानियों के नमूने">
            {BOOKS.map(([cover, title, kind]) => (
              <li key={title} className="book" data-cover={cover}>
                <strong>{title}</strong>
                <span>{kind}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="closing">
          <div>
            <h2>फोन, टैबलेट और लैपटॉप, तीनों पर</h2>
            <p className="lead">ऐप की तरह इंस्टॉल हो जाता है, और बिना इंटरनेट के भी पढ़ सकते हो।</p>
          </div>
          <Link href="/login" className="btn main">
            Log in
          </Link>
        </section>
      </main>
    </div>
  );
}
