CREATE TABLE "domain_verification_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"session_token_hash" text NOT NULL,
	"domain" text NOT NULL,
	"nonce_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	CONSTRAINT "domain_verification_challenges_nonce_hash_unique" UNIQUE("nonce_hash")
);
--> statement-breakpoint
ALTER TABLE "domain_verification_challenges" ADD CONSTRAINT "domain_verification_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_domain_verification_challenges_session_state" ON "domain_verification_challenges" USING btree ("user_id","session_token_hash","domain","consumed_at","expires_at");--> statement-breakpoint
CREATE INDEX "idx_domain_verification_challenges_expiry" ON "domain_verification_challenges" USING btree ("expires_at");