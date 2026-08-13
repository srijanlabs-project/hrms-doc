import { Field, ID, ObjectType } from "@nestjs/graphql";

/**
 * "GraphQL optional layer" catalog gap closure — deliberately flat scalar
 * fields only, no nested relation resolvers (avoids N+1/dataloader
 * complexity). See platform/graphql/graphql.module.ts for scope boundaries.
 */
@ObjectType("Employee")
export class EmployeeType {
  @Field(() => ID)
  id!: string;

  @Field()
  employeeCode!: string;

  @Field()
  legalName!: string;

  @Field(() => String, { nullable: true })
  preferredName?: string | null;

  @Field(() => String, { nullable: true })
  departmentId?: string | null;

  @Field()
  status!: string;
}
