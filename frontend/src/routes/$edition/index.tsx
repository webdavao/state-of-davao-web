import { createFileRoute, notFound } from '@tanstack/react-router'

import { ReportPending } from '@/components/report/report-pending'
import { ReportView } from '@/components/report/report-view'
import {
  editionReleaseQueryOptions,
  resultsKeys,
  useEditionRelease,
} from '@/hooks/use-results'
import { surveyKeys, surveySchemaQueryOptions, useSurveySchema } from '@/hooks/use-survey'
import type { EditionReleasePayload } from '@/lib/results-schema'
import {
  buildReportJsonLd,
  DEFAULT_OG_IMAGE,
  isValidEditionSlug,
  SITE_ORIGIN,
} from '@/lib/structured-data'
import type { EditionSchema } from '@/lib/survey-schema'

export const Route = createFileRoute('/$edition/')({
  loader: async ({ context, params }) => {
    const { edition } = params
    if (!isValidEditionSlug(edition)) {
      throw notFound()
    }

    await Promise.allSettled([
      context.queryClient.prefetchQuery(editionReleaseQueryOptions(edition)),
      context.queryClient.prefetchQuery(surveySchemaQueryOptions(edition)),
    ])

    const release =
      context.queryClient.getQueryData<EditionReleasePayload>(resultsKeys.release(edition)) ?? null
    const schema =
      context.queryClient.getQueryData<EditionSchema>(surveyKeys.schema(edition)) ?? null

    if (!release && !schema) {
      throw notFound()
    }

    return { edition, release, schema }
  },
  head: ({ loaderData, params }) => {
    const edition = loaderData?.edition ?? params.edition
    const canonical = `${SITE_ORIGIN}/${edition}`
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
          { property: 'og:url', content: canonical },
          { property: 'og:image', content: DEFAULT_OG_IMAGE },
          { name: 'twitter:title', content: title },
          { name: 'twitter:description', content: description },
          { name: 'twitter:image', content: DEFAULT_OG_IMAGE },
        ],
        links: [{ rel: 'canonical', href: canonical }],
        scripts: [
          {
            type: 'application/ld+json',
            children: JSON.stringify(buildReportJsonLd(release, canonical)),
          },
        ],
      }
    }

    const title = `State of Davao Web ${edition} — Report status`
    const description = `Publication status and next steps for the State of Davao Web ${edition} community survey report.`
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: canonical }],
    }
  },
  component: EditionReportPage,
})

function EditionReportPage() {
  const { edition } = Route.useParams()
  const loaderData = Route.useLoaderData()
  const releaseQuery = useEditionRelease(edition)
  const schemaQuery = useSurveySchema(edition)

  const release = releaseQuery.data ?? loaderData.release
  const schema = schemaQuery.data ?? loaderData.schema

  if (release) {
    return <ReportView payload={release} />
  }

  return (
    <ReportPending
      edition={edition}
      title={schema?.title}
      surveyStatus={schema?.status}
    />
  )
}
