import type { ContractHarness } from '../storage/contract.ts';
import type { FormSubmission } from '../forms/types.ts';
import { answerRows } from '../forms/inbox.ts';
import { filesIn } from '../forms/uploads.ts';
import { CloudClient, CloudError } from './client.ts';
import type { FormsFixture } from './forms-contract.ts';
import { changeAccess, editsAnything, type Member } from './grants.ts';
import { encodeChange, type CloudStudioSettings, type FormsAccess } from './protocol.ts';

/*
 * Reading and handling submissions from the studio (spec §6.13): who may see
 * which, and that someone who only handles forms reaches nothing else of the
 * site. The fixture's site has `CONTACT_FORM` and `FEEDBACK_FORM`; its admin
 * reads both, its `forms` person has no role on the site and reads only
 * `contact`, and nobody else reads any.
 */

type Fixture = {
  settings: CloudStudioSettings;
  origin: string;
  fetch: typeof fetch;
  forms: FormsFixture;
};
type SignIn<F> = (
  fixture: F,
  person: 'admin' | 'editor' | 'forms',
) => Promise<{ client: CloudClient; member: Member; forms: FormsAccess | undefined }>;

export function submissionsContract<F extends Fixture>(
  create: () => Promise<F>,
  signIn: SignIn<F>,
  t: ContractHarness,
): void {
  const { describe, it, equal } = t;
  const ok = (value: unknown, message: string) => {
    equal(Boolean(value), true, message);
  };

  let ips = 0;
  async function send(fixture: F, form: string, fields: Record<string, string>): Promise<void> {
    const answer = await fixture.fetch(
      `${fixture.settings.api}/forms/${encodeURIComponent(fixture.settings.project)}/${form}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
          origin: fixture.origin,
          'cf-connecting-ip': `192.0.2.${String((ips++ % 250) + 1)}`,
        },
        body: new URLSearchParams(fields).toString(),
      },
    );
    equal(answer.status, 200, `a ${form} submission is taken`);
  }
  const contact = (name: string, message: string, department = 'other') => ({
    name,
    email: `${name.toLowerCase()}@example.edu`,
    department,
    message,
  });
  /** How a request was refused: its status, or null when it wasn't. */
  const refusal = (work: Promise<unknown>): Promise<number | null> =>
    work.then(
      () => null,
      (error: unknown) => (error instanceof CloudError ? error.status : -1),
    );
  const idOf = (list: FormSubmission[], name: string) =>
    list.find((one) => one.values.name === name)?.id ?? '';

  describe('submissions', () => {
    it('lets an admin read, search, count, mark, export and delete them', async () => {
      const fixture = await create();
      const { client, forms } = await signIn(fixture, 'admin');
      equal(forms, 'all', 'an admin reads every form');
      equal(
        (await client.forms()).forms.map((one) => [one.name, one.title, one.total, one.new]),
        [
          ['contact', 'Contact us', 0, 0],
          ['feedback', 'Feedback', 0, 0],
        ],
        'the forms are listed, empty ones too',
      );
      await send(fixture, 'contact', contact('Ada', 'Is the library open on Sunday?'));
      await send(fixture, 'contact', contact('Grace', 'How do I renew my library card?'));
      await send(fixture, 'feedback', { comment: 'Lovely library' });
      const kept = await fixture.forms.submissions('contact');
      const ada = idOf(kept, 'Ada');
      const grace = idOf(kept, 'Grace');

      const all = await client.submissions('contact');
      equal(all.form.name, 'contact', 'a list carries its form');
      equal(
        all.items.map((one) => one.id).sort(),
        [ada, grace].sort(),
        'and holds that form’s submissions only',
      );
      equal(all.counts, { new: 2, handled: 0, spam: 0 }, 'with how many of each status');
      ok(!JSON.stringify(all).includes('ipHash'), 'and nothing of the sender’s address');
      const page = await client.submissions('contact', { limit: 1, offset: 1 });
      equal([page.items.length, page.total], [1, 2], 'a page knows how many there are');
      const found = await client.submissions('contact', { search: 'RENEW library' });
      equal(
        found.items.map((one) => one.id),
        [grace],
        'a search matches every word, in any case',
      );
      equal(found.counts.new, 2, 'and leaves the counts alone');

      const { ids } = await client.markSubmissions('contact', [ada, 'sub_gone'], 'handled');
      equal(ids, [ada], 'marking says which changed');
      const one = await client.submission('contact', ada);
      equal(one.submission.status, 'handled', 'it’s handled');
      ok(one.submission.handledBy?.name && one.submission.handledAt, 'by someone, at a time');
      equal(one.submission.values.message, 'Is the library open on Sunday?', 'with its answers');
      const fresh = await client.submissions('contact', { status: 'new' });
      equal(
        fresh.items.map((each) => each.id),
        [grace],
        'a list can hold one status',
      );
      equal(fresh.counts, { new: 1, handled: 1, spam: 0 }, 'and the counts follow');
      equal((await client.forms()).forms[0]?.new, 1, 'as the list of forms does');
      await client.markSubmissions('contact', [ada], 'new');
      equal(
        (await client.submission('contact', ada)).submission.handledBy,
        null,
        'marked new again, nobody handled it',
      );

      const exported = await client.exportSubmissions('contact', { search: 'renew' });
      equal(exported.count, 1, 'an export holds what matches');
      ok(exported.csv.includes('Grace') && !exported.csv.includes('Ada'), 'and only that');

      equal(
        (await client.deleteSubmissions('contact', [ada])).ids,
        [ada],
        'deleting says what went',
      );
      equal(await refusal(client.submission('contact', ada)), 404, 'and it’s gone');
      equal(await refusal(client.submission('feedback', grace)), 404, 'a form has only its own');
      equal(
        await refusal(client.submissions('nope')),
        404,
        'and a form the site lacks isn’t there',
      );
    });

    it('hands out a file by a link of its own, and deletes it with its submission', async () => {
      const fixture = await create();
      const body = new FormData();
      body.append('comment', 'A picture of it');
      const picture = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3);
      body.append('attachments', new File([picture], 'Übersicht "1".jpg', { type: 'text/html' }));
      const posted = await fixture.fetch(
        `${fixture.settings.api}/forms/${encodeURIComponent(fixture.settings.project)}/feedback`,
        {
          method: 'POST',
          headers: {
            accept: 'application/json',
            origin: fixture.origin,
            'cf-connecting-ip': '192.0.2.251',
          },
          body,
        },
      );
      equal(posted.status, 200, 'the post is taken');
      const { client } = await signIn(fixture, 'admin');
      const [sent] = (await client.submissions('feedback')).items;
      const id = sent?.id ?? '';
      const file = filesIn(sent?.values ?? {})[0]?.id ?? '';
      const { url } = await client.submissionFile('feedback', id, file);
      const got = await fixture.fetch(url);
      equal(got.status, 200, 'the link needs no sign-in');
      equal(new Uint8Array(await got.arrayBuffer()), picture, 'and gives what was sent');
      equal(got.headers.get('content-type'), 'image/jpeg', 'as what it is, not what it claimed');
      const header = (name: string) => got.headers.get(name) ?? '';
      ok(header('content-disposition').startsWith('attachment;'), 'always as a download');
      equal(header('x-content-type-options'), 'nosniff', 'never as a guess');
      equal(
        await refusal(client.submissionFile('feedback', id, 'file_nope')),
        404,
        'a file it doesn’t have isn’t there',
      );
      equal((await fixture.fetch(`${url}x`)).status, 404, 'nor is one by a link made up');
      const handler = await signIn(fixture, 'forms');
      equal(
        await refusal(handler.client.submissionFile('feedback', id, file)),
        403,
        'someone without the form gets no link',
      );
      const { csv } = await client.exportSubmissions('feedback');
      ok(csv.includes(`${id}/files/${file}`), 'an export links to it');
      await client.deleteSubmissions('feedback', [id]);
      equal(await fixture.forms.files(), 0, 'deleting the submission deletes the file');
      equal((await fixture.fetch(url)).status, 404, 'and the link with it');
    });

    it('says where a submission went', async () => {
      const fixture = await create();
      await fixture.forms.keys({ resend: true, akismet: false });
      await fixture.forms.configure('contact', {
        notify: ['desk@example.edu'],
        match: 'first',
        rules: [
          {
            id: 'admissions',
            when: { field: 'department', op: 'is', value: 'admissions' },
            notify: ['admissions@example.edu'],
          },
        ],
        confirmation: { subject: 'Thanks', body: 'We have your message.' },
      });
      await send(fixture, 'contact', contact('Ada', 'When do applications open?', 'admissions'));
      const id = idOf(await fixture.forms.submissions('contact'), 'Ada');
      const { client } = await signIn(fixture, 'forms');
      const read = await client.submission('contact', id);
      equal(
        read.rules,
        ['When Department is Admissions, notify admissions@example.edu.'],
        'the rule that caught it, as a sentence',
      );
      equal(
        read.deliveries.map((one) => [one.kind, one.to, one.status]),
        [
          ['notification', 'admissions@example.edu', 'sent'],
          ['confirmation', 'ada@example.edu', 'sent'],
        ],
        'and each email it asked for',
      );
      ok(!JSON.stringify(read).includes('We have your message'), 'without the email’s own words');
    });

    it('lets an admin, and nobody else, set what a form emails', async () => {
      const fixture = await create();
      await fixture.forms.keys({ resend: false, akismet: false });
      const { client } = await signIn(fixture, 'admin');
      const first = await client.formEmails('contact');
      equal(first.form.name, 'contact', 'the settings carry their form');
      equal(first.sendsFrom, null, 'and say while the site can’t send email');
      const emails = {
        notify: ['Desk@example.edu'],
        match: 'every' as const,
        rules: [
          {
            id: 'admissions',
            when: { field: 'department', op: 'is' as const, value: 'admissions' },
            notify: ['admissions@example.edu'],
          },
        ],
        confirmTo: 'email',
        confirmation: { subject: 'Thanks, {name}', body: 'We have your message.' },
        copy: 'always' as const,
        replyTo: 'desk@example.edu',
      };
      const saved = await client.saveFormEmails('contact', { emails, version: first.version });
      ok(saved.ok, 'they’re saved');
      await fixture.forms.keys({ resend: true, akismet: false });
      const again = await client.formEmails('contact');
      equal(again.emails, { ...emails, notify: ['desk@example.edu'] }, 'and read back');
      ok(again.sendsFrom !== null, 'with the address they come from');
      const { match: _match, ...older } = emails;
      const kept = await client.saveFormEmails('contact', {
        emails: older,
        version: again.version,
      });
      equal(
        kept.ok ? kept.emails.match : null,
        'every',
        'and a studio that says no match keeps it',
      );
      const late = await client.saveFormEmails('contact', { emails, version: null });
      equal(late.ok ? null : late.reason, 'conflict', 'an older copy never replaces them');
      const wrong = await client.saveFormEmails('contact', {
        emails: { notify: ['nobody'], rules: [], confirmation: { subject: '{message}', body: '' } },
        version: again.version,
      });
      equal(wrong.ok ? null : wrong.reason, 'invalid', 'what can’t work is refused');
      equal(wrong.ok ? 0 : wrong.problems.length, 2, 'saying each problem');
      equal(await refusal(client.formEmails('nope')), 404, 'a form the site lacks isn’t there');
      const handler = await signIn(fixture, 'forms');
      equal(
        await Promise.all([
          refusal(handler.client.formEmails('contact')),
          refusal(handler.client.saveFormEmails('contact', { emails, version: again.version })),
        ]),
        [403, 403],
        'someone who only handles the form can’t see or change them',
      );
    });

    it('lets an admin, and nobody else, say how long submissions are kept, and pause a form', async () => {
      const fixture = await create();
      await fixture.forms.keys({ resend: false, akismet: true });
      const { client } = await signIn(fixture, 'admin');
      equal(
        await client.formStorage('contact'),
        { retentionDays: 183, akismet: true, spamKey: true },
        'six months and checked, unless someone says otherwise',
      );
      const { version } = await client.formEmails('contact');
      const storage = { retentionDays: 30, akismet: false };
      equal(
        await client.saveFormStorage('contact', storage),
        { ...storage, spamKey: true },
        'they’re saved',
      );
      equal(await client.formStorage('contact'), { ...storage, spamKey: true }, 'and read back');
      equal(
        (await client.formEmails('contact')).version,
        version,
        'without making the emails someone has open an older copy',
      );
      await send(fixture, 'contact', contact('Ada', 'Is the library open on Sunday?'));
      const [first] = (await client.submissions('contact')).items;
      equal(
        first && Date.parse(first.expiresAt ?? '') - Date.parse(first.createdAt),
        30 * 86_400_000,
        'what’s sent next is kept that long',
      );
      equal(first?.spam, 'off', 'and isn’t shown to Akismet');
      equal(
        await refusal(client.saveFormStorage('contact', { retentionDays: 5, akismet: true })),
        400,
        'a time that isn’t offered is refused',
      );

      equal(await client.pauseForm('contact', true), { paused: true }, 'a form is paused');
      equal((await client.submissions('contact')).paused, true, 'and says so');
      const form = `${fixture.settings.api}/forms/${encodeURIComponent(fixture.settings.project)}/contact`;
      const post = await fixture.fetch(form, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
          origin: fixture.origin,
          'cf-connecting-ip': '192.0.2.251',
        },
        body: new URLSearchParams(contact('Ben', 'Where do I park for the talk?')).toString(),
      });
      equal(post.status, 503, 'to whoever sends it too');
      equal(await client.formStorage('contact'), { ...storage, spamKey: true }, 'the rest stays');
      await fixture.forms.kill(true);
      equal(
        await client.pauseForm('contact', false),
        { paused: true },
        'one Vesper stopped stays stopped',
      );
      await fixture.forms.kill(false);
      equal((await client.submissions('contact')).paused, false, 'and only until Vesper lets it');

      const handler = await signIn(fixture, 'forms');
      equal(
        await Promise.all([
          refusal(handler.client.formStorage('contact')),
          refusal(handler.client.saveFormStorage('contact', storage)),
          refusal(handler.client.pauseForm('contact', true)),
        ]),
        [403, 403, 403],
        'someone who only handles the form can do none of it',
      );
      equal(await refusal(client.pauseForm('nope', true)), 404, 'nor can a form the site lacks');
    });

    it('lets someone who only handles forms sign in, and see only theirs', async () => {
      const fixture = await create();
      await send(fixture, 'contact', contact('Ada', 'Is the library open on Sunday?'));
      await send(fixture, 'feedback', { comment: 'Lovely library' });
      const id = idOf(await fixture.forms.submissions('contact'), 'Ada');
      const { client, member, forms } = await signIn(fixture, 'forms');
      equal(member.role, 'forms', 'they have no other role');
      equal(forms, ['contact'], 'and are told which forms are theirs');
      equal(
        (await client.forms()).forms.map((one) => one.name),
        ['contact'],
        'only their form is listed',
      );
      equal(
        (await client.markSubmissions('contact', [id], 'handled')).ids,
        [id],
        'they can handle what it holds',
      );
      const others = [
        client.submissions('feedback'),
        client.exportSubmissions('feedback'),
        client.markSubmissions('feedback', ['x'], 'spam'),
        client.deleteSubmissions('feedback', ['x']),
        client.submission('feedback', 'x'),
      ];
      equal(
        await Promise.all(others.map(refusal)),
        [403, 403, 403, 403, 403],
        'another form is refused',
      );
    });

    it('keeps the submissions of a form the site no longer has within reach', async () => {
      const fixture = await create();
      await fixture.forms.keep({
        id: 'sub_tour',
        form: 'book-a-tour',
        values: { name: 'Ada', 'party-size': '4' },
        status: 'new',
        spam: 'off',
        fired: [],
        createdAt: new Date().toISOString(),
      });
      const desk = await signIn(fixture, 'forms');
      equal(
        (await desk.client.forms()).forms.map((one) => one.name),
        ['contact'],
        'only those with access to it are told of it',
      );
      equal(await refusal(desk.client.submissions('book-a-tour')), 403, 'nobody else reads it');
      const { client } = await signIn(fixture, 'admin');
      equal(
        (await client.forms()).forms.map((one) => [one.name, one.title, one.total, one.removed]),
        [
          ['contact', 'Contact us', 0, undefined],
          ['feedback', 'Feedback', 0, undefined],
          ['book-a-tour', 'Book a tour', 1, true],
        ],
        'it’s listed after the site’s own, as one the site no longer has',
      );
      const list = await client.submissions('book-a-tour');
      equal([list.total, list.items[0]?.values.name], [1, 'Ada'], 'its submissions are listed');
      const { form, submission } = await client.submission('book-a-tour', 'sub_tour');
      equal(
        answerRows(form, submission.values).map((row) => [row.label, row.answer]),
        [
          ['Name', 'Ada'],
          ['Party size', '4'],
        ],
        'and read, answer by answer',
      );
      ok((await client.exportSubmissions('book-a-tour')).csv.includes('Ada'), 'and exported');
      equal(await refusal(client.formEmails('book-a-tour')), 404, 'it has no emails to set');
      equal(
        (await client.deleteSubmissions('book-a-tour', ['sub_tour'])).ids,
        ['sub_tour'],
        'and deleted',
      );
      equal((await client.forms()).forms.length, 2, 'with none left, it’s gone from the list');
      equal(await refusal(client.submissions('book-a-tour')), 404, 'and from the site');
    });

    it('refuses someone who only handles forms everything else of the site', async () => {
      const fixture = await create();
      const { client, member } = await signIn(fixture, 'forms');
      const change = {
        op: 'put' as const,
        path: 'src/content/pages/about.md',
        bytes: new TextEncoder().encode('Changed\n'),
      };
      const save = await client
        .saveDraft({ changes: [encodeChange(change)], message: { summary: 'Update “About”' } })
        .then(
          (answer) => answer.ok,
          () => false,
        );
      equal(save, false, 'they can’t save');
      const asked = [
        client.tree(),
        client.blobs(['0'.repeat(40)]),
        client.drafts(),
        client.publish([]),
        client.reviews(),
        client.requestReview({ drafts: [] }),
        client.schedule(),
        client.hold([], '2099-01-01T00:00:00.000Z'),
        client.status('0'.repeat(40)),
        client.openPreview(),
        client.preview(),
        client.live(),
      ];
      equal(
        await Promise.all(asked.map(refusal)),
        asked.map(() => 403),
        'and every other request is refused',
      );
      equal(editsAnything(member), false, 'as the studio works out for itself');
      const manifest = {
        site: { srcDir: 'src' },
        collections: [],
        forms: [],
      } as unknown as Parameters<typeof changeAccess>[1];
      equal(changeAccess(member, manifest, [change]).ok, false, 'from the same rules');
      const signedInStill = await client.refresh();
      equal(signedInStill.member.role, 'forms', 'their sign-in renews like anyone’s');
    });

    it('reads who has forms access on every request', async () => {
      const fixture = await create();
      const editor = await signIn(fixture, 'editor');
      equal(editor.forms, undefined, 'an editor reads no forms unless given some');
      equal(await refusal(editor.client.forms()), 403, 'and is refused them');
      await fixture.forms.access('editor', ['feedback']);
      equal(
        (await editor.client.forms()).forms.map((one) => one.name),
        ['feedback'],
        'given one, they see it at once',
      );
      equal((await editor.client.refresh()).forms, ['feedback'], 'and hear of it as they renew');

      const { client } = await signIn(fixture, 'forms');
      equal(await refusal(client.submissions('contact')), null, 'someone reads their form');
      await fixture.forms.access('forms', null);
      equal(await refusal(client.submissions('contact')), 403, 'until it’s taken away');
      ok((await refusal(client.refresh())) !== null, 'and with nothing left, their sign-in ends');
    });
  });
}
