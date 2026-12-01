import { projects } from '../projects';

// Plain links (not next/link) so each project loads with only its own styles.
const BASE_PATH = '/playground';

export default function PlaygroundPage() {
  return (
    <>
      {/* The homepage is outside this Next app (basePath /playground), so a plain link is correct. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="back" href="/">← Rory Green</a>
      <h1>Playground</h1>
      <table className="link-table link-table-projects" role="table" aria-label="Projects">
        <thead role="rowgroup">
          <tr role="row"><th scope="col" role="columnheader">Project</th><th scope="col" role="columnheader">Role</th></tr>
        </thead>
        <tbody role="rowgroup">
          {projects.map((project) => {
            const external = project.href.startsWith('https://');
            return (
              <tr key={project.href} role="row">
                <th scope="row" role="rowheader">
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
                <td role="cell">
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
