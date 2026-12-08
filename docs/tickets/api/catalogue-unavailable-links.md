# Serve a verified replacement link for a catalogue file its host deleted

**Area:** api, data · **Priority:** P3
**Blocked by:** [catalogue curation](../features/map-catalogue-curation.md)

The sync records each external file's last page check in `file.availability`
(`packages/api/src/catalog/availability.ts`), and the game offers no download for a `missing` one.
Hostuje.net answers „404 Nie odnaleziono pliku” for Leśne Wzgórza (`ke00nvoj5kougrppgkosp5bg`)
and Leśna Wojna (`ujzzze1gvcdialvwcagzxv0a`), so they stay listed without a working link. The five
moddb.com entries are `blocked` by a Cloudflare challenge, which says nothing about their files.

## Scope

- Once the curation selection by `source.documentId` exists, let it name a replacement file URL
  for an entry with an owner-approved source basis. The replacement goes through the same page check
  and, when the [external-host resolvers](external-file-hosts.md) handle its host, their download.
- Do not invent mirrors, bypass a host's access control or treat a `blocked` page as `missing`.

## Verify

- A synthetic catalogue with a `missing` entry and a curated replacement serves the replacement URL
  and its own check; removing the replacement restores the `missing` state on the next sync.
- Recheck the two hostuje.net entries and report any still without a verified source.
