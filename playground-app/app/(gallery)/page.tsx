import { projects } from '../projects';

// Plain links (not next/link) so each project loads with only its own styles.
const BASE_PATH = '/playground';

export default function PlaygroundPage() {
  return (
    <>
      {/* The homepage is outside this Next app (basePath /playground), so a plain link is correct. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="back" href="/">← Rory Green</a>
      <header className="playground-heading">
        <h1>Playground</h1>
        <p>Things I build on the side.</p>
      </header>
      <table className="link-table link-table-projects" aria-label="Projects">
        <thead>
          <tr><th scope="col">Project</th><th scope="col">Role</th></tr>
        </thead>
        <tbody>
          {projects.map((project) => {
            const external = project.href.startsWith('https://');
            return (
              <tr key={project.href}>
                <th scope="row">
                  {external ? (
                    // Sites outside rorygreen.co open in a new tab.
                    <a href={project.href} target="_blank" rel="noopener">
                      {project.title}
                    </a>
                  ) : (
                    <a href={`${BASE_PATH}${project.href}`}>{project.title}</a>
                  )}
                  <span className="link-table-description">{project.description}</span>
                </th>
                <td>
                  {project.role}
                  {project.symbol && <span className="link-table-icon" aria-hidden="true">{project.symbol}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
