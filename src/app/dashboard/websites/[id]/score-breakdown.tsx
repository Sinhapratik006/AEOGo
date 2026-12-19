import { Card, Notice } from "@/components/ui";
import { AI_WEIGHT, REVIEW_CRITERIA, type AiReview, type Pillar, type PillarScore } from "@/lib/aeo/scoring";
import { formatDate } from "@/lib/format";

const AI_PERCENT = Math.round(AI_WEIGHT * 100);

export const reviewerName = (review: AiReview) => (review.engine === "anthropic" ? "Claude" : "AI");

/** How the score was reached: measured checks, the AI review, and any limit from blocked crawlers. */
export function ScoreBreakdown({ pillar, score, review }: { pillar: Pillar; score: PillarScore; review: AiReview | null }) {
  const result = review?.pillars[pillar];
  return (
    <div className="space-y-4">
      {score.limit && score.final === score.limit.max && (
        <Notice tone="red" title={`Your score is limited to ${score.limit.max}`}>
          This is because {score.limit.reason}. Fix this first: nothing else helps until they can read your site.
        </Notice>
      )}
      {review && result && score.ai !== null ? (
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold text-ink-900">
              {reviewerName(review)}&apos;s content review: {score.ai}/100
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              {100 - AI_PERCENT}% of this score is measured checks ({score.checks}/100) and {AI_PERCENT}% is this review.{" "}
              {reviewerName(review)} read {review.urls.length === 1 ? "your main page" : `${review.urls.length} key pages`} on{" "}
              {formatDate(review.reviewedAt)}. The review only changes when their content does.
            </p>
          </div>
          <ul className="space-y-3 text-sm">
            {REVIEW_CRITERIA[pillar].map((c) => {
              const grade = result.criteria[c.id];
              if (!grade) return null;
              return (
                <li key={c.id}>
                  <p className="flex justify-between gap-3 font-medium text-ink-900">
                    <span>{c.label}</span>
                    <span>{grade.score}/10</span>
                  </p>
                  <p className="mt-0.5 text-ink-600">{grade.reason}</p>
                </li>
              );
            })}
          </ul>
          {result.improvements.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink-900">To raise this part</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink-700">
                {result.improvements.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ol>
            </div>
          )}
        </Card>
      ) : (
        <p className="text-sm text-ink-500">The AI content review wasn&apos;t available for this audit, so this score comes from the measured checks only.</p>
      )}
    </div>
  );
}
