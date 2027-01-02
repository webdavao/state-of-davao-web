import { createFileRoute, notFound } from '@tanstack/react-router'

import { ACTIVE_EDITION } from '@/content/edition'
import {
  editionReleaseQueryOptions,
  resultsKeys,
  useEditionRelease,
} from '@/hooks/use-results'
import { editionsQueryOptions, surveyKeys, useEditions } from '@/hooks/use-survey'
import type { EditionReleasePayload } from '@/lib/results-schema'
import { buildReportJsonLd, DEFAULT_OG_IMAGE, SITE_ORIGIN } from '@/lib/structured-data'
import type { EditionSummary } from '@/lib/survey-schema'
import { ReportPending } from '@/report/report-pending'
import { ReportView } from '@/report/report-view'

const REPORT_CANONICAL = `${SITE_ORIGIN}/${ACTIVE_EDITION}`

export const Route = createFileRoute('/2026/')({
  loader: async ({ context }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(editionReleaseQueryOptions(ACTIVE_EDITION)),
      context.queryClient.prefetchQuery(editionsQueryOptions()),
    ])

    const release =
      context.queryClient.getQueryData<EditionReleasePayload>(
        resultsKeys.release(ACTIVE_EDITION),
      ) ?? null
    const editions =
      context.queryClient.getQueryData<EditionSummary[]>(surveyKeys.editions()) ?? []
    const editionSummary = editions.find((item) => item.edition === ACTIVE_EDITION) ?? null

    if (!release && !editionSummary) {
      throw notFound()
    }

    return { release, editionSummary }
  },
  head: ({ loaderData }) => {
    const release = loaderData?.release

    if (release) {
      const title = `${release.report.title} — Report`
      const description = release.report.subtitle
      return {
        meta: [
          { title },
          { name: 'description', content: description },
          { property: 'og:type', content: 'article' },
          { property: 'og:title', content: title },
          { property: 'og:description', content: description },
          { property: 'og:url', content: REPORT_CANONICAL },
          { property: 'og:image', content: DEFAULT_OG_IMAGE },
          { name: 'twitter:title', content: title },
          { name: 'twitter:description', content: description },
          { name: 'twitter:image', content: DEFAULT_OG_IMAGE },
        ],
        links: [{ rel: 'canonical', href: REPORT_CANONICAL }],
        scripts: [
          {
            type: 'application/ld+json',
            children: JSON.stringify(buildReportJsonLd(release, REPORT_CANONICAL)),
          },
        ],
      }
    }

    const title = `State of Davao Web ${ACTIVE_EDITION} — Report status`
    const description = `Publication status and next steps for the State of Davao Web ${ACTIVE_EDITION} community survey report.`
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: REPORT_CANONICAL },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: REPORT_CANONICAL }],
    }
  },
  component: Report2026Page,
})

function Report2026Page() {
  const loaderData = Route.useLoaderData()
  const releaseQuery = useEditionRelease(ACTIVE_EDITION)
  const editionsQuery = useEditions()

  const release = releaseQuery.data ?? loaderData.release
  const editionSummary =
    editionsQuery.data?.find((item) => item.edition === ACTIVE_EDITION) ?? loaderData.editionSummary

  if (release) {
    return <ReportView payload={release} />
  }

  return (
    <ReportPending
      edition={ACTIVE_EDITION}
      title={editionSummary?.title}
      surveyStatus={editionSummary?.status}
    />
  )
}
