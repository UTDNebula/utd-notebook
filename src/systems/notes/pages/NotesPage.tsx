import EmptyStateCard from '@src/lib/components/EmptyStateCard';
import { api } from '@src/lib/trpc/server';
import type { SectionWithFilesWithUserMetadata } from '@src/server/db/models';
import FilesGrid from '@src/systems/notes/components/FilesGrid';
import HandwrittenFilter from '@src/systems/notes/components/Filters';
import LinkCard from '@src/systems/notes/components/LinkCard';
import SectionHeader from '@src/systems/notes/components/SectionHeader';
import UploadNotes from '@src/systems/notes/components/UploadNotes';
import {
  noteQueryToDescription,
  noteQueryToTitle,
  parseNoteSlug,
  type NoteQuery,
} from '@src/systems/notes/utils/noteSlug';

type NotesPageProps = {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{ [key: string]: string }>;
};

async function fetchSections(
  query: NoteQuery,
): Promise<SectionWithFilesWithUserMetadata[]> {
  switch (query.type) {
    case 'course':
      return api.section.getNotesByCourse({
        prefix: query.prefix,
        number: query.number,
      });
    case 'professor':
      return api.section.getNotesByProfessor({
        profFirst: query.profFirst,
        profLast: query.profLast,
      });
    case 'courseAndProfessor':
      return api.section.getNotesByCourseAndProfessor({
        prefix: query.prefix,
        number: query.number,
        profFirst: query.profFirst,
        profLast: query.profLast,
      });
  }
}

function canonicalizeQuery(
  query: NoteQuery,
  sections: SectionWithFilesWithUserMetadata[],
): NoteQuery {
  if (sections.length === 0) return query;
  const s = sections[0]!;
  if (query.type === 'professor') {
    return { ...query, profFirst: s.profFirst, profLast: s.profLast };
  }
  if (query.type === 'courseAndProfessor') {
    return { ...query, profFirst: s.profFirst, profLast: s.profLast };
  }
  return query;
}

function totalFileCount(sections: SectionWithFilesWithUserMetadata[]): number {
  return sections.reduce((sum, s) => sum + s.files.length, 0);
}

function buildBreadcrumbs(query: NoteQuery) {
  const items: { label: string; href?: string }[] = [{ label: 'Notes' }];

  switch (query.type) {
    case 'course':
      items.push({ label: `${query.prefix} ${query.number}` });
      break;
    case 'professor':
      items.push({ label: `${query.profFirst} ${query.profLast}` });
      break;
    case 'courseAndProfessor':
      items.push({
        label: `${query.prefix} ${query.number}`,
        href: `/notes/${query.prefix}/${query.number}`,
      });
      items.push({ label: `${query.profFirst} ${query.profLast}` });
      break;
  }

  return items;
}

function getProfessorLinks(
  sections: SectionWithFilesWithUserMetadata[],
  query: NoteQuery,
) {
  if (query.type !== 'course') return [];

  const profMap = new Map<string, { profFirst: string; profLast: string }>();
  for (const s of sections) {
    const key = `${s.profFirst}|${s.profLast}`;
    if (!profMap.has(key)) {
      profMap.set(key, { profFirst: s.profFirst, profLast: s.profLast });
    }
  }

  return Array.from(profMap.values()).map((prof) => ({
    href: `/notes/${query.prefix}/${query.number}/${prof.profFirst}/${prof.profLast}`,
    title: `${prof.profFirst} ${prof.profLast}`,
    description: `${query.prefix} ${query.number} sections taught by this professor`,
  }));
}

function getCourseLinks(
  sections: SectionWithFilesWithUserMetadata[],
  query: NoteQuery,
) {
  if (query.type !== 'professor') return [];

  const courseMap = new Map<string, { prefix: string; number: string }>();
  for (const s of sections) {
    const key = `${s.prefix}|${s.number}`;
    if (!courseMap.has(key)) {
      courseMap.set(key, { prefix: s.prefix, number: s.number });
    }
  }

  return Array.from(courseMap.values())
    .sort((a, b) =>
      `${a.prefix} ${a.number}`.localeCompare(`${b.prefix} ${b.number}`),
    )
    .map((course) => ({
      href: `/notes/${course.prefix}/${course.number}/${query.profFirst}/${query.profLast}`,
      title: `${course.prefix} ${course.number}`,
      description: `Sections taught by ${query.profFirst} ${query.profLast}`,
    }));
}

function filterSections(
  sections: SectionWithFilesWithUserMetadata[],
  handwritten: string | undefined,
): SectionWithFilesWithUserMetadata[] {
  if (handwritten !== 'true' && handwritten !== 'false') return sections;
  const isHandwritten = handwritten === 'true';
  return sections.map((s) => ({
    ...s,
    files: s.files.filter((f) => f.handwritten === isHandwritten),
  }));
}

function buildUploadQuery(query: NoteQuery): string {
  switch (query.type) {
    case 'course':
      return `${query.prefix} ${query.number}`;
    case 'professor':
      return `${query.profFirst} ${query.profLast}`;
    case 'courseAndProfessor':
      return `${query.prefix} ${query.number} ${query.profFirst} ${query.profLast}`;
  }
}

export default async function NotesPage({
  params,
  searchParams,
}: NotesPageProps) {
  const [{ slug }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const query = parseNoteSlug(slug);

  if (!query) {
    return (
      <EmptyStateCard
        title="Invalid URL"
        description="Could not parse the notes URL. Try /notes/CS/3341 for a course or /notes/John/Smith for a professor."
      />
    );
  }

  const sections = await fetchSections(query);
  const displayQuery = canonicalizeQuery(query, sections);
  const filteredSections = filterSections(
    sections,
    resolvedSearchParams.handwritten,
  );
  const fileCount = totalFileCount(filteredSections);

  return (
    <>
      <SectionHeader
        title={noteQueryToTitle(displayQuery)}
        description={noteQueryToDescription(displayQuery)}
        metaLabel={`${fileCount} note${fileCount === 1 ? '' : 's'}`}
        breadcrumbs={buildBreadcrumbs(displayQuery)}
      />

      <div className="flex flex-wrap items-center gap-4">
        <HandwrittenFilter />
        <UploadNotes query={buildUploadQuery(displayQuery)} />
      </div>

      {fileCount === 0 ? (
        <EmptyStateCard
          title="No notes yet"
          description="No notes have been uploaded for this query yet."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Links to course+prof combo pages */}
          {(displayQuery.type === 'course' ||
            displayQuery.type === 'professor') && (
            <>
              {(() => {
                const links =
                  displayQuery.type === 'course'
                    ? getProfessorLinks(filteredSections, displayQuery)
                    : getCourseLinks(filteredSections, displayQuery);
                if (links.length <= 1) return null;
                return (
                  <div className="col-span-full">
                    <h2 className="mb-3 text-lg font-semibold">
                      {displayQuery.type === 'course'
                        ? 'Filter by professor'
                        : 'Filter by course'}
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {links.map((link) => (
                        <LinkCard
                          key={link.href}
                          href={link.href}
                          title={link.title}
                          description={link.description}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}
            </>
          )}

          {/* Notes grouped by section */}
          {filteredSections.map((s) => (
            <div key={s.id} className="col-span-full">
              <h2 className="mb-3 text-lg font-semibold">
                {s.prefix} {s.number}.{s.sectionCode} — {s.term} {s.year}
                <span className="ml-2 text-sm font-normal text-slate-600 dark:text-slate-400">
                  {s.profFirst} {s.profLast}
                </span>
              </h2>
              <FilesGrid files={s.files} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
