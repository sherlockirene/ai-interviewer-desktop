// Storybook docs story for setup guidance.
import type { Meta, StoryObj } from '@storybook/react-vite';

import Github from '../assets/github.svg';
import Discord from '../assets/discord.svg';
import Youtube from '../assets/youtube.svg';
import Tutorials from '../assets/tutorials.svg';
import Styling from '../assets/styling.png';
import Context from '../assets/context.png';
import Assets from '../assets/assets.png';
import Docs from '../assets/docs.png';
import Share from '../assets/share.png';
import FigmaPlugin from '../assets/figma-plugin.png';
import Testing from '../assets/testing.png';
import Accessibility from '../assets/accessibility.png';
import Theming from '../assets/theming.png';
import AddonLibrary from '../assets/addon-library.png';

const RightArrow = () => (
  <svg
    viewBox="0 0 14 14"
    width="8px"
    height="14px"
    style={{
      marginLeft: '4px',
      display: 'inline-block',
      shapeRendering: 'inherit',
      verticalAlign: 'middle',
      fill: 'currentColor',
    }}
  >
    <path d="m11.1 7.35-5.5 5.5a.5.5 0 0 1-.7-.7L10.04 7 4.9 1.85a.5.5 0 1 1 .7-.7l5.5 5.5c.2.2.2.5 0 .7Z" />
  </svg>
);

const ConfigureDocs = () => (
  <>
    <div className="sb-container">
      <div className="sb-section-title">
        # Configure your project
        <br />
        <br />
        Because Storybook works separately from your app, you'll need to
        configure it for your specific stack and setup. Below, explore guides
        for configuring Storybook with popular frameworks and tools. If you get
        stuck, learn how you can ask for help from our community.
      </div>
      <div className="sb-section">
        <div className="sb-section-item">
          <img
            src={Styling}
            alt="A wall of logos representing different styling technologies"
          />
          <h4 className="sb-section-item-heading">Add styling and CSS</h4>
          <p className="sb-section-item-paragraph">
            Like with web applications, there are many ways to include CSS
            within Storybook. Learn more about setting up styling within
            Storybook.
          </p>
          <a
            href="https://storybook.js.org/docs/configure/styling-and-css/?renderer=react"
            target="_blank"
            rel="noreferrer"
          >
            Learn more
            <RightArrow />
          </a>
        </div>
        <div className="sb-section-item">
          <img
            src={Context}
            alt="An abstraction representing the composition of data for a component"
          />
          <h4 className="sb-section-item-heading">Provide context and mocking</h4>
          <p className="sb-section-item-paragraph">
            Often when a story doesn't render, it's because your component is
            expecting a specific environment or context (like a theme provider)
            to be available.
          </p>
          <a
            href="https://storybook.js.org/docs/writing-stories/decorators/?renderer=react#context-for-mocking"
            target="_blank"
            rel="noreferrer"
          >
            Learn more
            <RightArrow />
          </a>
        </div>
        <div className="sb-section-item">
          <img
            src={Assets}
            alt="Typography and asset samples"
          />
          <div>
            <h4 className="sb-section-item-heading">Load assets and resources</h4>
            <p className="sb-section-item-paragraph">
              To link static files (like fonts) to your projects and stories,
              use the staticDirs configuration option to specify folders to load
              when starting Storybook.
            </p>
            <a
              href="https://storybook.js.org/docs/configure/images-and-assets/?renderer=react"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
        </div>
      </div>
    </div>
    <div className="sb-container">
      <div className="sb-section-title">
        # Do more with Storybook
        <br />
        <br />
        Now that you know the basics, let's explore other parts of Storybook
        that will improve your experience. This list is just to get you
        started. You can customise Storybook in many ways to fit your needs.
      </div>
      <div className="sb-section">
        <div className="sb-features-grid">
          <div className="sb-grid-item">
            <img
              src={Docs}
              alt="A screenshot showing the autodocs tag being set, pointing a docs page being generated"
            />
            <h4 className="sb-section-item-heading">Autodocs</h4>
            <p className="sb-section-item-paragraph">
              Auto-generate living, interactive reference documentation from
              your components and stories.
            </p>
            <a
              href="https://storybook.js.org/docs/writing-docs/autodocs/?renderer=react"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
          <div className="sb-grid-item">
            <img
              src={Share}
              alt="A browser window showing a Storybook being published to a chromatic.com URL"
            />
            <h4 className="sb-section-item-heading">Publish to Chromatic</h4>
            <p className="sb-section-item-paragraph">
              Publish your Storybook to review and collaborate with your entire
              team.
            </p>
            <a
              href="https://storybook.js.org/docs/sharing/publish-storybook/?renderer=react#publish-storybook-with-chromatic"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
          <div className="sb-grid-item">
            <img
              src={FigmaPlugin}
              alt="Windows showing the Storybook plugin in Figma"
            />
            <h4 className="sb-section-item-heading">Figma Plugin</h4>
            <p className="sb-section-item-paragraph">
              Embed your stories into Figma to cross-reference the design and
              live implementation in one place.
            </p>
            <a
              href="https://storybook.js.org/docs/sharing/design-integrations/?renderer=react#embed-storybook-in-figma-with-the-plugin"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
          <div className="sb-grid-item">
            <img src={Testing} alt="Screenshot of tests passing and failing" />
            <h4 className="sb-section-item-heading">Testing</h4>
            <p className="sb-section-item-paragraph">
              Use stories to test a component in all its variations, no matter
              how complex.
            </p>
            <a
              href="https://storybook.js.org/docs/writing-tests/?renderer=react"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
          <div className="sb-grid-item">
            <img
              src={Accessibility}
              alt="Screenshot of accessibility tests passing and failing"
            />
            <h4 className="sb-section-item-heading">Accessibility</h4>
            <p className="sb-section-item-paragraph">
              Automatically test your components for a11y issues as you develop.
            </p>
            <a
              href="https://storybook.js.org/docs/writing-tests/accessibility-testing/?renderer=react"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
          <div className="sb-grid-item">
            <img
              src={Theming}
              alt="Screenshot of Storybook in light and dark mode"
            />
            <h4 className="sb-section-item-heading">Theming</h4>
            <p className="sb-section-item-paragraph">
              Theme Storybook's UI to personalize it to your project.
            </p>
            <a
              href="https://storybook.js.org/docs/configure/theming/?renderer=react"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
              <RightArrow />
            </a>
          </div>
        </div>
      </div>
    </div>
    <div className="sb-addon">
      <div className="sb-addon-text">
        <h4>Addons</h4>
        <p className="sb-section-item-paragraph">
          Integrate your tools with Storybook to connect workflows.
        </p>
        <a href="https://storybook.js.org/addons/" target="_blank" rel="noreferrer">
          Discover all addons
          <RightArrow />
        </a>
      </div>
      <div className="sb-addon-img">
        <img
          src={AddonLibrary}
          alt="Integrate your tools with Storybook to connect workflows."
        />
      </div>
    </div>
    <div className="sb-section sb-socials">
      <div className="sb-section-item">
        <img src={Github} alt="Github logo" className="sb-explore-image" />
        Join our contributors building the future of UI development.
        <a
          href="https://github.com/storybookjs/storybook"
          target="_blank"
          rel="noreferrer"
        >
          Star on GitHub
          <RightArrow />
        </a>
      </div>
      <div className="sb-section-item">
        <img src={Discord} alt="Discord logo" className="sb-explore-image" />
        <div>
          Get support and chat with frontend developers.
          <a
            href="https://discord.gg/storybook"
            target="_blank"
            rel="noreferrer"
          >
            Join Discord server
            <RightArrow />
          </a>
        </div>
      </div>
      <div className="sb-section-item">
        <img src={Youtube} alt="Youtube logo" className="sb-explore-image" />
        <div>
          Watch tutorials, feature previews and interviews.
          <a
            href="https://www.youtube.com/@chromaticui"
            target="_blank"
            rel="noreferrer"
          >
            Watch on YouTube
            <RightArrow />
          </a>
        </div>
      </div>
      <div className="sb-section-item">
        <img src={Tutorials} alt="A book" className="sb-explore-image" />
        <p>Follow guided walkthroughs on for key workflows.</p>
        <a href="https://storybook.js.org/docs" target="_blank" rel="noreferrer">
          Read documentation
          <RightArrow />
        </a>
      </div>
    </div>
  </>
);

const meta = {
  title: 'Storybook/Configure',
  component: ConfigureDocs,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ConfigureDocs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
