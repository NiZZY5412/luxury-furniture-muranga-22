
import "../styles/about.css";

const values = [
  ["◇", "Timeless Elegance", "Explore furniture styles that bring sophistication and character to your living spaces."],
  ["♡", "Comfort & Living", "Discover furniture choices designed around the spaces where everyday life happens."],
  ["✦", "Attention to Detail", "Explore the finishes, forms and details that make each furniture piece distinctive."],
  ["▱", "Inspired Spaces", "Find furniture inspiration for living rooms, bedrooms, dining spaces and offices."],
];

export default function About() {
  return (
    <main className="about-page">

      {/* HERO SECTION */}
      <section className="about-hero">

        <div className="about-hero-content">

          <span>OUR BRAND · OUR PHILOSOPHY</span>

          <h1 className="about-main-heading">
            <span className="about-hero-title-line">
              A Beautiful Space
            </span>

            <span className="about-hero-title-line">
              Begins With <em>Furniture.</em>
            </span>
          </h1>

          <p>
            Discover furniture for living spaces that deserve
            elegance, comfort and character.
          </p>

          <a href="/shop" className="about-primary-button">
            Explore Our Collection →
          </a>

        </div>

        <div className="about-hero-decoration">
          <span>LF</span>
          <small>LUXURY FURNITURE MURANG'A</small>
        </div>

      </section>

      {/* INTRODUCTION */}
      <section className="about-introduction">

        <div className="about-intro-label">
          <span>01 / WHO WE ARE</span>
          <div />
        </div>

        <div className="about-intro-content">
          <h2>
            More Than Furniture.
            <br />
            <em>A Way of Living.</em>
          </h2>

          <p>
            LUXURY FURNITURE MURANG'A brings together furniture
            inspiration for people looking to create beautiful,
            functional and welcoming spaces.
          </p>

          <p>
            From living rooms and bedrooms to dining and office
            spaces, explore furniture collections designed to
            complement different lifestyles and interior preferences.
          </p>

          <a href="/shop" className="about-text-link">
            Discover the collection →
          </a>
        </div>

      </section>

      {/* VALUES */}
      <section className="about-values">

        <div className="about-section-heading">
          <span>02 / WHAT MATTERS TO US</span>

          <h2>
            The Art of <em>Living Beautifully.</em>
          </h2>

          <p>
            A thoughtful approach to the furniture and spaces
            that shape everyday life.
          </p>
        </div>

        <div className="about-values-grid">
          {values.map(([icon, title, description], index) => (
            <article className="about-value-card" key={title}>

              <span className="about-value-number">
                0{index + 1}
              </span>

              <div className="about-value-icon">{icon}</div>

              <h3>{title}</h3>

              <p>{description}</p>

            </article>
          ))}
        </div>

      </section>

      {/* COLLECTION */}
      <section className="about-collection">

        <div>
          <span>03 / EXPLORE THE POSSIBILITIES</span>

          <h2>
            Find Your Style.
            <br />
            Create Your <em>Space.</em>
          </h2>

          <p>
            Browse furniture inspiration across different spaces
            and discover pieces that suit your preferences.
          </p>

          <a href="/shop" className="about-primary-button">
            Shop Furniture →
          </a>
        </div>

        <div className="about-collection-art">
          <span>THE ART OF INTERIOR LIVING</span>

          <div className="about-art-circle">⌂</div>

          <small>SPACE · STYLE · COMFORT</small>
        </div>

      </section>

    </main>
  );
}
