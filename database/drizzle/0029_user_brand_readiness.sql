CREATE TABLE "user_brand_readiness" (
  "user_id" text PRIMARY KEY NOT NULL,
  "data" jsonb NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "user_brand_readiness_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action
);
