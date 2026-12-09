CREATE TABLE "outlet_branches" (
    "id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "capacity" INTEGER NOT NULL CHECK ("capacity" > 0),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "outlet_branches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "outlet_branches_code_key" ON "outlet_branches"("code");
