// The HogQL of /admin. A person counts once over the whole period.

import type { Range } from "./periods";

function within({ start, end }: Range, column = "timestamp"): string {
  if (!Number.isInteger(start) || !Number.isInteger(end)) throw new Error("range bounds must be whole seconds");
  return `${column} >= fromUnixTimestamp(${start}) and ${column} < fromUnixTimestamp(${end})`;
}

/** One row of people: [visited, signed up, saw the prices, saw the card form, paid] */
export const funnelQuery = (range: Range) => `select countIf(v), countIf(s), countIf(p), countIf(f), countIf(b)
from (
  select person_id,
    countIf(event = '$pageview') > 0 as v,
    countIf(event = 'signup_completed') > 0 as s,
    countIf(event in ('quiz_plans_viewed', 'checkout_viewed')) > 0 as p,
    countIf(event = 'checkout_payment_form_ready') > 0 as f,
    countIf(event = 'purchase_completed') > 0 as b
  from events
  where ${within(range)} and event in ('$pageview', 'signup_completed', 'quiz_plans_viewed', 'checkout_viewed', 'checkout_payment_form_ready', 'purchase_completed')
  group by person_id
)`;

/** [day, people] */
export const dailyQuery = (range: Range) => `select toString(toDate(toTimeZone(timestamp, 'Europe/Paris'))) as day, uniq(person_id) as people
from events
where ${within(range)} and event = '$pageview'
group by day order by day limit 100`;

const vital = (metric: string) => `event = 'web_vital' and properties.metric = '${metric}'`;

/** [page, views, people, visits, LCP p75, LCP count, INP p75, INP count] */
export const pagesQuery = (range: Range) => `select properties.$pathname as page,
  countIf(event = '$pageview') as views,
  uniqIf(person_id, event = '$pageview') as people,
  uniqIf(properties.$session_id, event = '$pageview') as visits,
  quantileIf(0.75)(toFloat(properties.value), ${vital("LCP")}) as lcp,
  countIf(${vital("LCP")}) as lcp_count,
  quantileIf(0.75)(toFloat(properties.value), ${vital("INP")}) as inp,
  countIf(${vital("INP")}) as inp_count
from events
where ${within(range)} and event in ('$pageview', 'web_vital')
group by page
having views > 0
order by people desc limit 50`;

/** [last page, visits that ended there] */
export const exitsQuery = (range: Range) => `select $end_pathname as last_page, count() as visits
from sessions
where ${within(range, "$start_timestamp")} and $pageview_count > 0
group by last_page order by visits desc limit 200`;

/** One row, among the people who paid in the period: [paid, location applied at least once] */
export const activationQuery = (range: Range) => `select count(), countIf(a)
from (
  select person_id,
    countIf(event = 'purchase_completed') > 0 as b,
    countIf(event in ('location_first_applied', 'desktop_location_applied')) > 0 as a
  from events
  where ${within(range)} and event in ('purchase_completed', 'location_first_applied', 'desktop_location_applied')
  group by person_id
)
where b`;

/** [event, reason, people] */
export const reasonsQuery = (range: Range) => `select event, coalesce(toString(properties.reason), 'other') as reason, uniq(person_id) as people
from events
where ${within(range)} and event in ('checkout_exit_reason', 'cancel_reason_selected')
group by event, reason order by people desc limit 100`;

/**
 * [kind, page, label, times, people]. Left out, because nothing broke: the
 * requests the page itself cancels (city search, at each letter typed), and the
 * "dead clicks" in a form field, on a video or on the show-password button.
 */
export const problemsQuery = (range: Range) => `select
  multiIf(event = '$exception', 'error', event = 'api_request_failed', 'api', 'click') as kind,
  coalesce(properties.$pathname, '') as page,
  multiIf(
    event = '$exception', arrayStringConcat(extractAll(substringUTF8(coalesce(toString(properties.$exception_values), ''), 1, 600), '[\\\\x20-\\\\x7E]+'), ' '),
    event = 'api_request_failed', concat(coalesce(toString(properties.endpoint), ''), ' ', coalesce(toString(properties.status), '')),
    substringUTF8(coalesce(toString(properties.$el_text), ''), 1, 80)) as label,
  count() as times,
  uniq(person_id) as people
from events
where ${within(range)} and (
  event = '$exception'
  or (event = 'api_request_failed' and not (coalesce(toString(properties.error), '') ilike '%abort%'))
  or (event in ('$dead_click', '$rageclick')
    and not match(elements_chain, '^(input|textarea|select|label|video)')
    and coalesce(toString(properties.$el_text), '') not in ('', 'Masquer', 'Afficher'))
)
group by kind, page, label order by people desc, times desc limit 300`;
