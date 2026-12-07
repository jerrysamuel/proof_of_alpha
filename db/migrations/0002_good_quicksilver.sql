CREATE TABLE "profile_sessions" (
	"token_hash" text NOT NULL,
	"caller" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "profile_sessions_token_hash_pk" PRIMARY KEY("token_hash")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"caller" text PRIMARY KEY NOT NULL,
	"agent_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "profile_sessions_caller_idx" ON "profile_sessions" USING btree ("caller");--> statement-breakpoint
CREATE INDEX "profile_sessions_expires_at_idx" ON "profile_sessions" USING btree ("expires_at");
