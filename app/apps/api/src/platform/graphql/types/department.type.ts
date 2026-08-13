import { Field, ID, ObjectType } from "@nestjs/graphql";

@ObjectType("Department")
export class DepartmentType {
  @Field(() => ID)
  id!: string;

  @Field()
  code!: string;

  @Field()
  name!: string;

  @Field()
  status!: string;

  @Field(() => String, { nullable: true })
  parentDepartmentId?: string | null;
}
