# ApplyCraft Privacy Data Map

## Account data

- Clerk: account identity, session cookies, and primary email address.
- Supabase PostgreSQL: internal user ID, Clerk ID, email, resumes, generated content, job applications, usage records, subscriptions, invoices, and billing event metadata.

## Resume and generation data

- Resume text and PDF uploads
- Job descriptions
- ATS scores and breakdowns
- Optimized resume JSON
- Cover letters
- Missing keywords and change summaries
- AI request metadata

PDF text extraction is server-supported by the existing PDF parsing implementation. Resume and job data may be sent to Anthropic for the requested AI generation.

## Job tracker data

The tracker stores company, role, URL, job description, status, notes, resume linkage, and optional application/follow-up/interview dates.

## Providers

- Clerk authentication
- Supabase PostgreSQL
- Anthropic Claude
- Vercel hosting, Analytics, and Speed Insights
- Browser and server PDF processing

Provider locations may differ and ApplyCraft has not verified exclusive Canadian hosting.

## Billing data

Paid checkout is not implemented. Future payment integration will store provider linkage and redacted invoice/event/subscription metadata, not card numbers or CVVs.

## Missing owner details

Before legal publication, the owner must confirm:

- Legal business name
- Privacy contact email
- Registered Canadian address, if applicable
- Governing jurisdiction and legal entity
- Applicable AI provider retention terms
- Final retention and deletion schedules
