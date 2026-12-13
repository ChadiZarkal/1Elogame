import { PageTest } from '@/app/redflagtest/PageTest';
import { quizPourLaPage } from '@/lib/rft/quizPublic';
import { withPrerenderTimeout } from '@/lib/prerenderTimeout';

/** Le questionnaire écrit dans la page : voir `app/redflagtest/page.tsx`. */
export const revalidate = 300;

/** Le Red Flag Test en anglais. Voir `app/redflagtest/page.tsx`. */
export default async function RedflagtestEnPage() {
  return <PageTest langue="en" quizInitial={await quizPourLaPage('en', withPrerenderTimeout)} />;
}
