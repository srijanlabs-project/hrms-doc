import { Field, Float, GraphQLISODateTime, ID, ObjectType } from "@nestjs/graphql";

@ObjectType("LeaveRequest")
export class LeaveRequestType {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  employeeId!: string;

  @Field()
  leaveType!: string;

  @Field(() => GraphQLISODateTime)
  startDate!: Date;

  @Field(() => GraphQLISODateTime)
  endDate!: Date;

  @Field(() => Float)
  days!: number;

  @Field()
  status!: string;
}
