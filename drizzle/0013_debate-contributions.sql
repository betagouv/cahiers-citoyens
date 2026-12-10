CREATE TABLE "debate_answers" (
	"contribution_id" text NOT NULL,
	"question_id" text NOT NULL,
	"text" text,
	"choices" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "debate_answers_pkey" PRIMARY KEY("contribution_id","question_id"),
	CONSTRAINT "debate_answers_not_empty_check" CHECK ("debate_answers"."text" is not null or cardinality("debate_answers"."choices") > 0)
);
--> statement-breakpoint
CREATE TABLE "debate_contributions" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text NOT NULL,
	"reference" text,
	"title" text,
	"author_id" text,
	"author_type" text,
	"postal_code" text,
	"department_code" text,
	"created_at" timestamp with time zone NOT NULL,
	"published_at" timestamp with time zone,
	"updated_at" timestamp with time zone,
	"words" "tsvector",
	"hidden_at" timestamp with time zone,
	CONSTRAINT "debate_contributions_author_type_check" CHECK ("debate_contributions"."author_type" in ('citizen', 'elected_official_or_institution', 'non_profit_organization', 'for_profit_organization')),
	CONSTRAINT "debate_contributions_postal_code_check" CHECK ("debate_contributions"."postal_code" ~ '^[0-9]{5}$')
);
--> statement-breakpoint
CREATE TABLE "debate_forms" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"theme" text,
	"title" text NOT NULL,
	CONSTRAINT "debate_forms_kind_check" CHECK ("debate_forms"."kind" in ('online_contribution', 'quick_questionnaire', 'local_meeting_report')),
	CONSTRAINT "debate_forms_theme_check" CHECK ("debate_forms"."theme" in ('democracy_and_citizenship', 'ecological_transition', 'state_and_public_services', 'taxes_and_public_spending')),
	CONSTRAINT "debate_forms_theme_kind_check" CHECK (("debate_forms"."theme" is null) = ("debate_forms"."kind" = 'local_meeting_report'))
);
--> statement-breakpoint
CREATE TABLE "debate_meeting_reports" (
	"contribution_id" text PRIMARY KEY NOT NULL,
	"author_role" text,
	"participant_count" integer,
	"meeting_date" date,
	"themes" text[] DEFAULT '{}'::text[] NOT NULL,
	"municipality_name" text,
	"event_url" text,
	"photos" text,
	"video" text,
	"documents" text,
	CONSTRAINT "debate_meeting_reports_author_role_check" CHECK ("debate_meeting_reports"."author_role" in ('organizer', 'participant')),
	CONSTRAINT "debate_meeting_reports_themes_check" CHECK ("debate_meeting_reports"."themes" <@ array['democracy_and_citizenship', 'ecological_transition', 'state_and_public_services', 'taxes_and_public_spending']::text[]),
	CONSTRAINT "debate_meeting_reports_participant_count_check" CHECK ("debate_meeting_reports"."participant_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "debate_questions" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "debate_questions_form_id_position_key" UNIQUE("form_id","position")
);
--> statement-breakpoint
ALTER TABLE "debate_answers" ADD CONSTRAINT "debate_answers_contribution_id_debate_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."debate_contributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_answers" ADD CONSTRAINT "debate_answers_question_id_debate_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."debate_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_contributions" ADD CONSTRAINT "debate_contributions_form_id_debate_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."debate_forms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_meeting_reports" ADD CONSTRAINT "debate_meeting_reports_contribution_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."debate_contributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_questions" ADD CONSTRAINT "debate_questions_form_id_debate_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."debate_forms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "debate_answers_question_id_idx" ON "debate_answers" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "debate_contributions_form_id_idx" ON "debate_contributions" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "debate_contributions_department_code_idx" ON "debate_contributions" USING btree ("department_code");--> statement-breakpoint
CREATE INDEX "debate_contributions_postal_code_idx" ON "debate_contributions" USING btree ("postal_code");--> statement-breakpoint
CREATE INDEX "debate_contributions_words_idx" ON "debate_contributions" USING gin ("words");