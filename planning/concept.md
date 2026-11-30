# OpenImmi --- Product Concept & Initial Specifications

**Working name:** OpenImmi\
**Document status:** Initial concept brief --- requirements to be
refined\
**Product category:** Open-source, local-first immigration document and
date management\
**Initial audience:** Ukrainians living in the United Kingdom\
**Long-term audience:** People of any nationality managing immigration
records in any country

------------------------------------------------------------------------

## 1. Product vision

OpenImmi is an open-source, privacy-first workspace that helps people
organise and understand their immigration documents, records, milestones
and important dates.

The product should make it straightforward to keep an organised view of
an individual's immigration journey without requiring them to upload
sensitive documents to an OpenImmi-operated cloud service.

Users choose where their files are stored --- for example, on their own
computer or in a cloud drive they control. OpenImmi provides a
browser-based interface to organise, display and navigate those records.

**Core principle: Your immigration. Your files. Your control.**

OpenImmi is intended to help users manage their own records. It is not,
at this stage, intended to provide legal advice, determine immigration
eligibility, submit visa applications or replace official government
services.

## 2. Problem to solve

Immigration can involve many documents and events over a long period of
time. People may need to keep track of:

-   Passports and identity documents.
-   Visas, permits and residence documents.
-   Application confirmations and correspondence.
-   Supporting evidence and certificates.
-   Important dates, such as document expiry dates, application dates,
    appointments and renewal deadlines.
-   A personal history of immigration applications, decisions and status
    changes.

These records are often scattered across folders, devices, email
accounts and cloud drives. It can be difficult to know what exists, find
the latest version of a document or remember an upcoming deadline.

OpenImmi aims to provide one clear, organised view of this information
while keeping control of the underlying files with the user.

## 3. Target audience and scope

### Initial audience

Ukrainians living in the United Kingdom, including people managing the
documents and dates associated with their UK immigration arrangements.

This is the initial audience for validation and early product
development, not a restriction on the product's identity or
functionality.

### Intended wider audience

The product should be designed so that it can benefit:

-   People of any nationality.
-   People living in any country other than their country of origin.
-   People managing different visa and immigration routes.
-   People who want a personal archive of immigration documents and
    milestones.

Avoid hard-coding the product's identity, terminology or data model
around Ukrainians or the UK. Country- and route-specific templates may
be added later, but the underlying product should remain internationally
usable.

## 4. Product principles

1.  **Local-first and privacy-first:** Users retain control of their
    documents and choose where those files are stored.
2.  **Open source:** The community version should be fully open source,
    with transparent development and the possibility of community
    contributions.
3.  **No mandatory OpenImmi cloud storage:** The core product should not
    require users to upload their documents to an OpenImmi-operated
    server.
4.  **User choice:** Support user-controlled local storage and, where
    technically feasible, user-controlled cloud storage.
5.  **Accessible to non-technical users:** A user should be able to use
    the browser interface without needing to understand how to run a
    development environment or manage a server.
6.  **Portable and interoperable:** Prefer ordinary files, folders and
    documented data formats over proprietary storage formats or vendor
    lock-in.
7.  **International by design:** Support different countries,
    nationalities, languages, document types and immigration routes over
    time.
8.  **Clear boundaries:** Make it clear that OpenImmi is an
    organisational tool, not an immigration authority or legal adviser.

## 5. Proposed user experience and deployment concept

The intended experience has two related parts.

### 5.1 Public website as an accessible front end

A person who is not technically confident should be able to visit the
OpenImmi public website and use its browser-based interface to work with
their own documents, subject to the browser's security and permission
model.

The public website would provide the application interface. It should
not imply that documents are uploaded to or stored by OpenImmi.

A user would select or grant access to the relevant document directory,
then use the interface to view their organised records and key dates.

**Important technical constraint:** A normal website cannot silently
browse arbitrary folders on a user's computer. Local file access must
use browser-supported mechanisms and explicit user permission. Browser
support and persistence behaviour vary. The implementation must explain
these limitations clearly and provide a suitable alternative where
direct folder access is unavailable.

### 5.2 Locally run application

The application should also be runnable locally, providing a browser
interface served from the user's own machine or environment.

This mode may offer more reliable access to local folders and may
support capabilities that a public website cannot provide directly.

The exact packaging and runtime approach is not yet decided. Options
could include a lightweight local server or another simple local
deployment method. The priority is a straightforward experience rather
than requiring users to become developers.

### 5.3 User-controlled cloud storage

The concept includes the ability to keep files in a cloud drive
controlled by the user, for example Google Drive, or in another secure
cloud-storage location.

The implementation method remains to be designed. Possible approaches
include:

-   A locally synchronised cloud-drive folder, accessed as a normal
    local directory.
-   An explicitly authorised integration with a cloud-storage provider.
-   A user-controlled shared folder or storage location, where the
    platform and browser permissions allow it.

Do not assume that a public website can access a user's cloud-drive
files merely because the user has an account with that provider. Any
integration will require an appropriate, explicit authorisation and a
carefully designed security model.

## 6. Core features discussed

The following are the initial core capabilities identified so far.

### 6.1 Document directory and organisation

-   Allow the user to point OpenImmi to a predefined folder structure
    containing their immigration documents.
-   Read and present the documents from that user-selected location,
    subject to granted permissions.
-   Visualise the document collection in a clear, navigable interface.
-   Keep the actual files in the user's chosen storage location rather
    than requiring a central OpenImmi document repository.

The exact folder structure, supported file types, indexing approach and
document categorisation rules are still to be specified.

### 6.2 Document visualisation

-   Present the user's immigration documents in an organised view.
-   Make it easy to find and open relevant documents.
-   Associate documents with relevant immigration records, categories or
    milestones where appropriate.

The precise viewer capabilities, metadata model, search and filtering
behaviour are not yet defined.

### 6.3 Key dates and reminders

-   Allow users to record important dates locally, associated with their
    immigration records and documents.
-   Visualise key dates in the application.
-   Potential date types include document expiry dates, application
    dates, appointment dates, decision dates and renewal deadlines.

The initial concept specifies date tracking and visualisation.
Notification channels, automated reminders, calendar integration and
background monitoring have not yet been agreed.

### 6.4 Local user data

-   User-entered information and application data should be stored
    locally or in a user-controlled location.
-   The application should avoid requiring a central user account or
    OpenImmi-hosted database for the core experience, if feasible.
-   The format and location of application metadata need to be defined
    alongside the document folder structure.

## 7. Privacy and security requirements

Privacy is a defining product principle, not an optional feature.

Initial requirements and design goals:

-   Do not require users to upload immigration documents to an
    OpenImmi-operated cloud service.
-   Keep documents in the user's selected local or user-controlled
    storage location.
-   Request only the file and folder permissions necessary for the
    features being used.
-   Explain clearly what the application can access and where
    information is stored.
-   Avoid collecting personal information or telemetry by default unless
    a clear, documented purpose and appropriate user choice are
    established.
-   Do not expose sensitive document contents, filenames or personal
    metadata through public URLs or third-party services.
-   Document the security implications of browser access, local hosting,
    cloud synchronisation and shared folders.
-   Treat immigration documents and associated metadata as highly
    sensitive.

**Security caveat:** Local-first storage does not automatically mean
that data is encrypted, backed up or protected from other people who can
access the user's device or cloud account. Encryption, access controls,
backup guidance and threat modelling require explicit design decisions.

## 8. Open-source and community model

The intended initial offering is a fully open-source community version.

The project should aim for:

-   Publicly available source code.
-   Transparent issue tracking and development discussions.
-   Community contributions and a clear contribution process.
-   Documented installation and usage instructions.
-   A documented data and folder structure to support portability.
-   Clear privacy and security documentation.

The open-source licence, governance model, contribution rules, release
process and hosting arrangements are not yet selected.

## 9. Branding and positioning

### Working name

**OpenImmi**

The name is a working name and has not yet been cleared for trademark,
domain, social-handle or software-project availability.

### Naming rationale

-   **Open** communicates open source, transparency, accessibility and
    community.
-   **Immi** provides a short association with immigration without
    restricting the brand to one nationality or country.
-   The name can work for a public website, browser interface, locally
    run application and open-source repository.

### Proposed tagline

**Your immigration. Your files. Your control.**

Alternative positioning lines considered:

-   Every document. Every date. One place.
-   Your journey, organised.
-   Immigration management, without giving up your privacy.

### Proposed short product description

OpenImmi is an open-source, privacy-first immigration workspace for
organising documents, records and important dates. It provides a
browser-based interface to information stored in locations chosen by the
user, such as their own computer or supported user-controlled cloud
storage.

## 10. Potential product structure

These are possible naming conventions, not confirmed product modules or
registered properties.

-   **OpenImmi** --- the overall project and product.
-   **OpenImmi Web** --- the browser-based interface served from the
    public website.
-   **OpenImmi Local** --- a locally run version of the application.
-   **OpenImmi Community** --- the open-source community edition and
    project ecosystem.

The product architecture should avoid unnecessary distinctions if one
application can serve both public-web and local deployments.

## 11. Initial technical considerations

These points follow from the product concept and should be investigated
during technical discovery.

### Browser file access

Evaluate browser APIs and permission models for selecting files and
directories. Confirm support across target browsers and operating
systems, including whether directory permissions persist between
sessions and how revocation is handled.

### Local runtime

Determine the simplest reliable way to run the application locally for
users who need broader or more dependable filesystem access.

### Cloud-drive access

Compare access through locally synchronised folders with direct provider
integrations. Assess authorisation scopes, token handling, provider
limitations, offline behaviour and whether document contents ever pass
through third-party infrastructure.

### Data model and portability

Define a portable representation for user-entered metadata, document
references, categories and dates. Avoid making the application dependent
on a proprietary database that is difficult for users to back up or
migrate.

### Privacy by architecture

Map every place data could travel: browser, local runtime, cloud-drive
provider, optional integrations and any future services. Make data flows
visible and minimise them.

These are areas for investigation, not decisions about a specific
technology stack.

## 12. Suggested initial development phases

A possible sequence for turning the concept into a product:

### Phase 1 --- Discovery and specification

-   Interview members of the initial Ukrainian-in-the-UK audience.
-   Identify the most common document categories and important dates.
-   Design a proposed folder structure and metadata model.
-   Define supported browsers, operating systems and storage scenarios.
-   Create a privacy and security threat model.
-   Decide the open-source licence.

### Phase 2 --- Minimum viable product

Potential MVP scope:

-   A browser-based interface.
-   Explicit selection of a user document folder, where supported.
-   A basic document list or library view.
-   Basic document opening or previewing.
-   User-entered key dates.
-   A simple calendar or timeline view.
-   Local persistence for application metadata.
-   Clear privacy and storage explanations.

The exact MVP scope should be validated before development.

### Phase 3 --- Local deployment and usability

-   Provide a simple local-running option.
-   Make setup usable by non-technical users.
-   Improve file and folder access reliability.
-   Add backup, restore and data portability guidance.
-   Test on common operating systems and browsers.

### Phase 4 --- Broader storage and international support

-   Evaluate integrations with user-controlled cloud drives.
-   Add configurable country and immigration-route document templates.
-   Add language support.
-   Improve search, filtering and document-to-milestone relationships.
-   Build community contribution and localisation workflows.

## 13. Questions and decisions still open

The following items were not settled in the initial discussion and
require further specification.

### Product and user experience

-   Which document categories should be included in the first release?
-   Should OpenImmi use a standard folder structure, adapt to an
    existing folder structure, or support both?
-   Should users manually enter metadata, or should optional local
    document parsing be explored?
-   What document formats must be supported?
-   Should the interface provide a timeline, calendar, dashboard or all
    three?
-   What level of customisation should users have?

### Storage and architecture

-   Which browsers and operating systems are in scope initially?
-   What is the preferred local runtime and packaging approach?
-   Should Google Drive support start with a locally synchronised folder
    or a direct integration?
-   Where exactly should application metadata be stored?
-   How should multiple devices, shared folders and concurrent changes
    be handled?
-   What backup and recovery model should be recommended?

### Privacy and security

-   Is encryption at rest within the application required, or delegated
    to the user's operating system and storage provider?
-   Should the application operate fully offline?
-   Will any optional analytics or diagnostics exist?
-   How should permissions and access revocation be communicated?
-   What security review and testing are required before public release?

### Project and brand

-   Which open-source licence should be used?
-   What community governance model is appropriate?
-   Are `openimmi` project names, domains and relevant trademarks
    available?
-   Should OpenImmi remain solely an immigration product, or could it
    later become part of a broader personal document-management
    platform?

## 14. Definition of the initial product promise

The initial product promise can be summarised as:

> OpenImmi gives people a simple way to organise and visualise their
> immigration documents and important dates through a browser-based
> interface, while keeping their files in storage they choose and
> control. It is open source, privacy-first and designed to work for
> people across nationalities and immigration systems.

This is the working product concept. Detailed functional requirements,
user stories, technical architecture, data structures and security
specifications should be developed in subsequent stages.
